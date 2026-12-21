"""Отложенные/тихие посты, медленный режим, мут, завершение опроса, комментарии и просмотры."""
import asyncio, json, re, time
from aiohttp import web
import forum as F
import forum_groups as G
from forum import FErr, J, api, ghost, jbody, to_int, users_map

P = F.P
DDL = """
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT '{}';
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS bg_data BYTEA;
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS bg_mime TEXT;
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS bg_rev INT NOT NULL DEFAULT 0;
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS color TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS emoji TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS banner_data BYTEA;
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS banner_mime TEXT;
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS banner_rev INT NOT NULL DEFAULT 0;
ALTER TABLE forum_groups ADD COLUMN IF NOT EXISTS slow INT NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS forum_group_mutes(group_id INT NOT NULL REFERENCES forum_groups(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL, until TIMESTAMPTZ NOT NULL, PRIMARY KEY(group_id,user_id));
CREATE TABLE IF NOT EXISTS forum_scheduled_msgs(id BIGSERIAL PRIMARY KEY, group_id INT NOT NULL REFERENCES forum_groups(id) ON DELETE CASCADE,
  sender_id BIGINT NOT NULL, body TEXT NOT NULL, silent BOOLEAN NOT NULL DEFAULT FALSE, at TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS forum_post_views(msg_id BIGINT NOT NULL REFERENCES forum_group_msgs(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL, PRIMARY KEY(msg_id,user_id));
CREATE TABLE IF NOT EXISTS forum_post_comments(id BIGSERIAL PRIMARY KEY, msg_id BIGINT NOT NULL REFERENCES forum_group_msgs(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL, body TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS forum_post_comments_idx ON forum_post_comments(msg_id,id);
"""


async def guard(me, c, slow=True):
    """Мут и медленный режим (админов не касаются). True — действует медленный режим."""
    if c.admin:
        return False
    gid = c.g["id"]
    left = await P().fetchval("SELECT ceil(extract(epoch FROM until-now()))::int FROM forum_group_mutes WHERE group_id=$1 AND user_id=$2 AND until>now()", gid, me)
    if left:
        raise FErr(403, "muted", "Вам запрещено писать ещё %d мин" % ((left + 59) // 60))
    sec = slow and not c.channel and await P().fetchval("SELECT slow FROM forum_groups WHERE id=$1", gid)
    if not sec:
        return False
    wait = await P().fetchval("SELECT ceil($3-extract(epoch FROM now()-max(created_at)))::int FROM forum_group_msgs WHERE group_id=$1 AND sender_id=$2", gid, me, sec)
    if wait and wait > 0:
        raise FErr(429, "slow", "Медленный режим: подождите %d сек" % wait)
    return True


async def decorate(me, c, out):
    """Счётчики просмотров и комментариев для постов канала."""
    ids = [m["id"] for m in out]
    if not c.channel or not ids:
        return
    await P().execute("INSERT INTO forum_post_views(msg_id,user_id) SELECT unnest($1::bigint[]),$2 ON CONFLICT DO NOTHING", ids, me)
    count = lambda t: P().fetch(f"SELECT msg_id,count(*)::int n FROM {t} WHERE msg_id=ANY($1::bigint[]) GROUP BY msg_id", ids)
    v = {r["msg_id"]: r["n"] for r in await count("forum_post_views")}
    k = {r["msg_id"]: r["n"] for r in await count("forum_post_comments")}
    for m in out:
        m["views"], m["cm"] = v.get(m["id"], 0), k.get(m["id"], 0)


@api
async def a_mod(request):
    """Всё управление одним запросом: act = state | slow | mute | schedule | unschedule | close_poll."""
    me = request["fuid"]
    d = await jbody(request)
    gid, act = to_int(d.get("id")), d.get("act")
    c = await G.ctx(me, gid, "member")
    if act == "close_poll":
        mid = to_int(d.get("mid"))
        author = await P().fetchval("SELECT sender_id FROM forum_group_msgs WHERE id=$1 AND group_id=$2", mid, gid)
        if not author or not (c.admin or author == me):
            raise FErr(403, "forbidden", "Завершить может автор или админ")
        await P().execute("UPDATE forum_polls SET closes_at=now() WHERE msg_id=$1 AND (closes_at IS NULL OR closes_at>now())", mid)
        return J({"ok": True})
    if not c.admin:
        raise FErr(403, "forbidden", "Нужны права админа")
    if act == "slow":
        sec = to_int(d.get("sec"))
        if sec not in (0, 10, 30, 60, 300, 900, 3600):
            raise FErr(400, "bad_value")
        await P().execute("UPDATE forum_groups SET slow=$2 WHERE id=$1", gid, sec)
    elif act == "mute":
        uid, mins = to_int(d.get("uid")), min(max(to_int(d.get("min")), 0), 525600)
        if await P().fetchval("SELECT 1 FROM forum_group_members WHERE group_id=$1 AND user_id=$2 AND role IN ('owner','admin')", gid, uid):
            raise FErr(400, "forbidden", "Админа заглушить нельзя")
        if mins:
            await P().execute("""INSERT INTO forum_group_mutes VALUES($1,$2,now()+make_interval(mins=>$3))
                ON CONFLICT(group_id,user_id) DO UPDATE SET until=EXCLUDED.until""", gid, uid, mins)
        else:
            await P().execute("DELETE FROM forum_group_mutes WHERE group_id=$1 AND user_id=$2", gid, uid)
    elif act == "schedule":
        if not c.can_post:
            raise FErr(403, "forbidden")
        text = str(d.get("text") or "").strip()[:G.TEXT_MAX]
        try:
            at = float(d.get("at"))
        except (TypeError, ValueError):
            at = 0
        if not text or not time.time() + 30 < at < time.time() + 366 * 86400:
            raise FErr(400, "bad_time", "Нужен текст и время в будущем (до года)")
        G.check_text(text)
        if await P().fetchval("SELECT count(*) FROM forum_scheduled_msgs WHERE group_id=$1", gid) >= 50:
            raise FErr(400, "limit", "Не больше 50 отложенных")
        await P().execute("INSERT INTO forum_scheduled_msgs(group_id,sender_id,body,silent,at) VALUES($1,$2,$3,$4,to_timestamp($5))", gid, me, text, bool(d.get("silent")), at)
    elif act == "unschedule":
        await P().execute("DELETE FROM forum_scheduled_msgs WHERE id=$1 AND group_id=$2", to_int(d.get("sid")), gid)
    mutes = await P().fetch("SELECT user_id FROM forum_group_mutes WHERE group_id=$1 AND until>now() LIMIT 30", gid)
    um = await users_map([r["user_id"] for r in mutes])
    return J({"slow": await P().fetchval("SELECT slow FROM forum_groups WHERE id=$1", gid),
              "mutes": [{"uid": r["user_id"], "name": (um.get(r["user_id"]) or ghost(r["user_id"]))["name"]} for r in mutes],
              "scheduled": [{"id": r["id"], "text": r["body"][:80], "at": r["at"].timestamp(), "silent": r["silent"]}
                            for r in await P().fetch("SELECT * FROM forum_scheduled_msgs WHERE group_id=$1 ORDER BY at", gid)]})


@api
async def a_comments(request):
    me = request["fuid"]
    d = await jbody(request) if request.method == "POST" else request.query
    gid, mid = to_int(d.get("id")), to_int(d.get("mid"))
    c = await G.ctx(me, gid, "see")
    if not c.channel or not await P().fetchval("SELECT 1 FROM forum_group_msgs WHERE id=$1 AND group_id=$2", mid, gid):
        raise FErr(404, "not_found", "Пост не найден")
    if request.method == "POST":
        if d.get("del"):
            await P().execute("DELETE FROM forum_post_comments WHERE id=$1 AND msg_id=$2 AND ($3 OR user_id=$4)", to_int(d.get("del")), mid, c.admin, me)
        else:
            if not c.member:
                raise FErr(403, "not_member", "Вступите в канал, чтобы комментировать")
            await guard(me, c)
            text = str(d.get("text") or "").strip()[:1000]
            if not text:
                raise FErr(400, "bad_message")
            G.check_text(text)
            if not G.bm().rate_ok(("fpc", me), 2):
                raise FErr(429, "too_fast", "Не так быстро")
            await P().execute("INSERT INTO forum_post_comments(msg_id,user_id,body) VALUES($1,$2,$3)", mid, me, text)
    rows = await P().fetch("SELECT * FROM (SELECT * FROM forum_post_comments WHERE msg_id=$1 ORDER BY id DESC LIMIT 200) q ORDER BY id", mid)
    um = await users_map([r["user_id"] for r in rows])
    return J({"admin": c.admin, "items": [{"id": r["id"], "uid": r["user_id"], "mine": r["user_id"] == me, "text": r["body"],
              "name": (um.get(r["user_id"]) or ghost(r["user_id"]))["name"]} for r in rows]})


async def publish_due():
    async with P().acquire() as con:
        async with con.transaction():
            done = []
            for r in await con.fetch("DELETE FROM forum_scheduled_msgs WHERE id IN (SELECT id FROM forum_scheduled_msgs WHERE at<=now() ORDER BY at LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING *"):
                title = await con.fetchrow("""SELECT g.title,g.kind FROM forum_groups g JOIN forum_group_members m ON m.group_id=g.id
                    WHERE g.id=$1 AND NOT g.deleted AND m.user_id=$2 AND (g.kind<>'channel' OR m.role IN ('owner','admin'))""", r["group_id"], r["sender_id"])
                if title:   # автор всё ещё вправе писать
                    mid = await con.fetchval("INSERT INTO forum_group_msgs(group_id,sender_id,body) VALUES($1,$2,$3) RETURNING id", r["group_id"], r["sender_id"], r["body"])
                    done.append((r, mid, title))
    for r, mid, g in done:
        if not r["silent"]:
            await G._safe(G._notify_mentions(r["group_id"], r["sender_id"], mid, r["body"], None))
            import forum_fcm
            if forum_fcm.enabled():
                forum_fcm.spawn(forum_fcm.group_msg(r["group_id"], r["sender_id"], g["title"], r["body"], None, None, False, g["kind"] == "channel"))


async def loop():
    while True:
        try:
            await publish_due()
        except Exception:
            F.log.exception("scheduled posts failed")
        await asyncio.sleep(15)


async def look(gid):
    r = await P().fetchrow("SELECT color,emoji,banner_rev,(banner_data IS NOT NULL) has FROM forum_groups WHERE id=$1", gid)
    return {"color": r["color"], "emoji": r["emoji"], "banner": r["banner_rev"] if r["has"] else 0}


@api
async def a_look(request):
    form = await request.post()
    gid = to_int(form.get("id"))
    await G.ctx(request["fuid"], gid, "admin")
    color, emoji = str(form.get("color") or ""), str(form.get("emoji") or "").strip()
    if color and not re.fullmatch("#[0-9a-fA-F]{6}", color):
        raise FErr(400, "bad_color")
    if len(emoji) > 8 or any(ord(ch) < 0x200D for ch in emoji):
        raise FErr(400, "bad_emoji", "Статус — это один эмодзи")
    f = form.get("file")
    data = f.file.read() if f is not None and hasattr(f, "file") else None
    if data is not None:
        mime = G._img_mime(data)
        if not data or len(data) > F.IMG_MAX or not mime:
            raise FErr(400, "bad_image", "Нужна картинка до 4 МБ (JPEG, PNG, WebP)")
        await P().execute("UPDATE forum_groups SET banner_data=$2,banner_mime=$3,banner_rev=banner_rev+1 WHERE id=$1", gid, data, mime)
    elif form.get("remove"):
        await P().execute("UPDATE forum_groups SET banner_data=NULL,banner_mime=NULL WHERE id=$1", gid)
    await P().execute("UPDATE forum_groups SET color=$2,emoji=$3 WHERE id=$1", gid, color, emoji)
    return J(await look(gid))


@api
async def a_look_get(request):
    gid = to_int(request.query.get("id"))
    await G.ctx(request["fuid"], gid, "see")
    return J(await look(gid))


async def a_banner(request):   # как аватарка: <img> не передаёт токен
    r = await P().fetchrow("SELECT banner_data,banner_mime FROM forum_groups WHERE id=$1 AND NOT deleted", to_int(request.match_info.get("gid")))
    if not r or not r["banner_data"]:
        raise web.HTTPNotFound()
    return web.Response(body=bytes(r["banner_data"]), content_type=r["banner_mime"],
                        headers={"Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff"})


BLOCKS = ("head", "actions", "notif", "link", "members", "bottom")
NUMS = {"alpha": (0, 100), "dim": (0, 90), "blur": (0, 20), "radius": (0, 32), "ava": (60, 180), "round": (0, 50), "banh": (80, 320)}


def clean_theme(t):
    """Только известные поля: чужой CSS и ссылки сюда не попадают."""
    def num(v, a, b):
        return min(max(to_int(v), a), b)
    def col(v):
        return v if isinstance(v, str) and re.fullmatch("#[0-9a-fA-F]{6}", v) else ""
    if not isinstance(t, dict):
        return {}
    o = {k: num(t[k], *r) for k, r in NUMS.items() if k in t}
    o.update({k: col(t.get(k)) for k in ("card", "text", "btn", "bg")})
    o["font"] = t.get("font") if t.get("font") in ("serif", "monospace", "cursive") else ""
    o["align"] = "left" if t.get("align") == "left" else "center"
    order = [b for b in dict.fromkeys(str(x) for x in (t.get("order") or [])) if b in BLOCKS]
    o["order"] = order + [b for b in BLOCKS if b not in order]
    o["hide"] = [b for b in ("link", "members") if b in (t.get("hide") or [])]   # выход и уведомления спрятать нельзя
    o["deco"] = [{"t": str(d.get("t") or "")[:40], "x": num(d.get("x"), 0, 90), "y": num(d.get("y"), 0, 3000),
                  "s": num(d.get("s"), 12, 120), "r": num(d.get("r"), -180, 180), "c": col(d.get("c"))}
                 for d in (t.get("deco") or [])[:30] if isinstance(d, dict)]
    return o


@api
async def a_theme(request):
    gid = to_int(request.query.get("id"))
    if request.method == "GET":
        await G.ctx(request["fuid"], gid, "see")
    else:
        form = await request.post()
        gid = to_int(form.get("id"))
        await G.ctx(request["fuid"], gid, "admin")
        try:
            t = clean_theme(json.loads(str(form.get("theme") or "{}")))
        except (ValueError, TypeError, AttributeError):
            raise FErr(400, "bad_theme")
        G.check_text(" ".join(d["t"] for d in t.get("deco", [])))
        f = form.get("file")
        if f is not None and hasattr(f, "file"):
            data = f.file.read()
            mime = G._img_mime(data)
            if not data or len(data) > F.IMG_MAX or not mime:
                raise FErr(400, "bad_image", "Нужна картинка до 4 МБ (JPEG, PNG, WebP)")
            await P().execute("UPDATE forum_groups SET bg_data=$2,bg_mime=$3,bg_rev=bg_rev+1 WHERE id=$1", gid, data, mime)
        elif form.get("remove"):
            await P().execute("UPDATE forum_groups SET bg_data=NULL,bg_mime=NULL WHERE id=$1", gid)
        await P().execute("UPDATE forum_groups SET theme=$2 WHERE id=$1", gid, json.dumps(t, ensure_ascii=False))
    r = await P().fetchrow("SELECT theme,bg_rev,(bg_data IS NOT NULL) has FROM forum_groups WHERE id=$1", gid)
    return J({"theme": json.loads(r["theme"]), "bg": r["bg_rev"] if r["has"] else 0})


async def a_bg(request):
    r = await P().fetchrow("SELECT bg_data,bg_mime FROM forum_groups WHERE id=$1 AND NOT deleted", to_int(request.match_info.get("gid")))
    if not r or not r["bg_data"]:
        raise web.HTTPNotFound()
    return web.Response(body=bytes(r["bg_data"]), content_type=r["bg_mime"],
                        headers={"Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff"})


def install(r, A):
    r.add_get(A + "/groups/theme", a_theme)
    r.add_post(A + "/groups/theme", a_theme)
    r.add_get(A + "/groups/bg/{gid}", a_bg)
    r.add_get(A + "/groups/look", a_look_get)
    r.add_post(A + "/groups/look", a_look)
    r.add_get(A + "/groups/banner/{gid}", a_banner)
    r.add_post(A + "/groups/mod", a_mod)
    r.add_get(A + "/groups/comments", a_comments)
    r.add_post(A + "/groups/comments", a_comments)
