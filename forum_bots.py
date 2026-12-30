"""Боты как в Telegram: команды с готовыми ответами без кода + Bot API (getMe, getUpdates, sendMessage) по токену."""
import asyncio
import hashlib
import hmac
import html
import json
import os
import secrets
import time
from urllib.parse import urlencode, urlsplit

import aiohttp
from aiohttp import web

import forum as F
import forum_names as N
from forum import FErr, J, api, jbody, to_int

P = F.P
BASE_ID = 7_000_000_000_000_000      # id ботов: не пересекаются с Telegram и влезают в число JS
END_ID = 8_000_000_000_000_000       # с него начинаются обычные аккаунты (forum.ACC_BASE): это люди
MAX_BOTS = 20


def is_bot(uid):
    return BASE_ID <= int(uid or 0) < END_ID


DDL = """
CREATE SEQUENCE IF NOT EXISTS forum_bot_seq;
CREATE TABLE IF NOT EXISTS forum_bots(
    bot_id BIGINT PRIMARY KEY, owner_id BIGINT NOT NULL, token TEXT NOT NULL UNIQUE, commands TEXT NOT NULL DEFAULT '{}');
ALTER TABLE forum_bots ADD COLUMN IF NOT EXISTS app_title TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_bots ADD COLUMN IF NOT EXISTS app_src TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS forum_bot_chats(bot_id BIGINT NOT NULL, user_id BIGINT NOT NULL, PRIMARY KEY(bot_id, user_id));
CREATE TABLE IF NOT EXISTS forum_bot_updates(
    id BIGSERIAL PRIMARY KEY, bot_id BIGINT NOT NULL, user_id BIGINT NOT NULL, msg_id BIGINT NOT NULL, text TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now());
ALTER TABLE forum_bot_updates ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_bot_updates ADD COLUMN IF NOT EXISTS conn BIGINT;
CREATE TABLE IF NOT EXISTS forum_bot_kb(msg_id BIGINT PRIMARY KEY, bot_id BIGINT NOT NULL, user_id BIGINT NOT NULL, markup TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS forum_bot_access(user_id BIGINT PRIMARY KEY, bot_id BIGINT NOT NULL, can_reply BOOLEAN NOT NULL DEFAULT FALSE);
ALTER TABLE forum_bots ADD COLUMN IF NOT EXISTS webhook TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_bots ADD COLUMN IF NOT EXISTS secret TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_bot_chats ADD COLUMN IF NOT EXISTS kb TEXT NOT NULL DEFAULT '';
ALTER TABLE forum_bots ADD COLUMN IF NOT EXISTS menu TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS forum_bot_updates_idx ON forum_bot_updates(bot_id, id);
"""


async def _say(bot, user, text):
    mid = await P().fetchval("INSERT INTO direct_messages(sender_id,recipient_id,body) VALUES($1,$2,$3) RETURNING id", bot, user, text)
    F.push_dm_all(bot, user, None, text, None, None)
    return mid


async def info(bot, me):
    """Что клиенту нужно знать о боте для чата и профиля. None — бота нет."""
    r = await P().fetchrow("SELECT b.commands,b.menu,b.owner_id,b.app_title,b.app_src,u.bio,"
                           "(SELECT count(*)::int FROM forum_bot_chats c WHERE c.bot_id=b.bot_id) users,"
                           "EXISTS(SELECT 1 FROM forum_bot_chats c WHERE c.bot_id=b.bot_id AND c.user_id=$2) started "
                           "FROM forum_bots b JOIN users u ON u.user_id=b.bot_id WHERE b.bot_id=$1", bot, me)
    if not r:
        return None
    cmds = [{"c": k, "t": v.split("\n")[0][:60]} for k, v in json.loads(r["commands"]).items()]
    if r["menu"]:                                     # список из setMyCommands главнее
        cmds = [{"c": "/" + x["command"], "t": x["description"]} for x in json.loads(r["menu"])]
    return {"about": r["bio"] or "", "commands": cmds, "users": r["users"], "started": r["started"],
            "mine": r["owner_id"] == me, "app": r["app_title"] if r["app_src"] else ""}


@api
async def a_info(request):
    return J({"bot": await info(to_int(request.query.get("id")), request["fuid"])})


async def on_message(user, peer, text, mid):
    """Сообщение пользователя боту. True — получатель бот."""
    if not is_bot(peer):
        # личное сообщение человеку, подключившему бота к своему аккаунту
        a = await P().fetchrow("SELECT bot_id FROM forum_bot_access WHERE user_id=$1", peer)
        if a and user != peer and not is_bot(user):
            await P().execute("INSERT INTO forum_bot_updates(bot_id,user_id,msg_id,text,kind,conn) VALUES($1,$2,$3,$4,'biz',$5)", a["bot_id"], user, mid, text, peer)
        return False
    raw = await P().fetchval("SELECT commands FROM forum_bots WHERE bot_id=$1", peer)
    if raw is None:
        return False
    cmd = text.split()[0].lower() if text.startswith("/") else ""
    if cmd == "/stop":
        await P().execute("DELETE FROM forum_bot_chats WHERE bot_id=$1 AND user_id=$2", peer, user)
    else:
        await P().execute("INSERT INTO forum_bot_chats(bot_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING", peer, user)
    await P().execute("INSERT INTO forum_bot_updates(bot_id,user_id,msg_id,text) VALUES($1,$2,$3,$4)", peer, user, mid, text)
    await P().execute("DELETE FROM forum_bot_updates WHERE at < now() - interval '1 day'")
    reply = json.loads(raw).get(cmd)
    if reply:
        await _say(peer, user, reply)
    return True


def _commands(src):
    out = {}
    for line in str(src or "").split("\n"):
        cmd, _, text = line.strip().partition(" ")
        if cmd.startswith("/") and text.strip() and len(out) < 30:
            out[cmd.lower()[:32]] = text.strip().replace("\\n", "\n")[:2000]
    return out


@api
async def a_bots(request):
    me = request["fuid"]
    if request.method == "POST":
        d = await jbody(request)
        bot = to_int(d.get("id"))
        if not bot:                                   # новый бот
            if await P().fetchval("SELECT count(*) FROM forum_bots WHERE owner_id=$1", me) >= MAX_BOTS:
                raise FErr(400, "limit", f"Не больше {MAX_BOTS} ботов")
            title = str(d.get("title") or "").strip()[:64]
            if not title:
                raise FErr(400, "bad_input", "Назовите бота")
            bot = BASE_ID + await P().fetchval("SELECT nextval('forum_bot_seq')")
            name = await N.check(d.get("username"), "user", bot)
            if not name.endswith("bot"):
                raise FErr(400, "bad_name", "Имя бота должно заканчиваться на «bot»")
            await P().execute("INSERT INTO users(user_id,username,first_name,last_name,last_seen) VALUES($1,NULL,$2,NULL,now())", bot, title)
            await N.put("user", bot, name)
            cmds = {"/start": f"Привет! Я {title}."}
            await P().execute("INSERT INTO forum_bots(bot_id,owner_id,token,commands) VALUES($1,$2,$3,$4)",
                              bot, me, f"{bot}:{secrets.token_urlsafe(32)}", json.dumps(cmds, ensure_ascii=False))
        else:                                         # изменить своего
            if not await P().fetchval("SELECT 1 FROM forum_bots WHERE bot_id=$1 AND owner_id=$2", bot, me):
                raise FErr(404, "not_found", "Бот не найден")
            if d.get("delete"):
                for t in ("forum_bot_access", "forum_bot_kb", "forum_bot_updates", "forum_bot_chats", "forum_bots"):
                    await P().execute(f"DELETE FROM {t} WHERE bot_id=$1", bot)
                await N.drop("user", bot)
                await P().execute("UPDATE users SET first_name='Удалённый бот', bio='', avatar_data=NULL, avatar_mime=NULL, banner_data=NULL, banner_mime=NULL WHERE user_id=$1", bot)
            elif d.get("revoke"):
                await P().execute("UPDATE forum_bots SET token=$2 WHERE bot_id=$1", bot, f"{bot}:{secrets.token_urlsafe(32)}")
            elif "title" in d:                        # профиль: имя, юзернейм, описание
                title = str(d.get("title") or "").strip()[:64]
                if not title:
                    raise FErr(400, "bad_input", "Назовите бота")
                name = await N.check(d.get("username"), "user", bot)
                if not name.endswith("bot"):
                    raise FErr(400, "bad_name", "Имя бота должно заканчиваться на «bot»")
                await N.put("user", bot, name)        # сначала юзернейм: если заняли, ничего не меняем
                await P().execute("UPDATE users SET first_name=$2, bio=$3 WHERE user_id=$1", bot, title, str(d.get("about") or "").strip()[:500])
            elif "app_src" in d:
                src = str(d.get("app_src") or "").strip()
                if len(src) > 200000:
                    raise FErr(400, "too_big", "Код приложения больше 200 КБ")
                if src and not src.startswith("<"):
                    u = urlsplit(src)
                    if u.scheme != "https" or not u.netloc or u.netloc.lower() == request.host.lower():
                        raise FErr(400, "bad_url", "Нужна ссылка https:// на другой сайт или HTML-код")
                await P().execute("UPDATE forum_bots SET app_title=$2, app_src=$3 WHERE bot_id=$1",
                                  bot, str(d.get("app_title") or "").strip()[:30] or "Открыть приложение", src)
            else:
                await P().execute("UPDATE forum_bots SET commands=$2 WHERE bot_id=$1", bot, json.dumps(_commands(d.get("commands")), ensure_ascii=False))
    rows = await P().fetch("SELECT b.bot_id,b.token,b.commands,b.app_title,b.app_src,u.first_name,u.bio,(u.avatar_data IS NOT NULL) av,(u.banner_data IS NOT NULL) bn,(SELECT count(*)::int FROM forum_bot_chats c WHERE c.bot_id=b.bot_id) users "
                           "FROM forum_bots b JOIN users u ON u.user_id=b.bot_id WHERE b.owner_id=$1 ORDER BY b.bot_id", me)
    names = await N.get_many("user", [r["bot_id"] for r in rows])
    return J({"bots": [{"id": r["bot_id"], "title": r["first_name"], "username": names.get(r["bot_id"], ""), "token": r["token"], "users": r["users"], "about": r["bio"] or "", "av": r["av"], "bn": r["bn"], "app_title": r["app_title"], "app_src": r["app_src"],
                        "commands": "\n".join(k + " " + v.replace("\n", "\\n") for k, v in json.loads(r["commands"]).items())} for r in rows]})


@api
async def a_bot_photo(request):
    """Аватар и обложка бота. Меняет только владелец."""
    me, form = request["fuid"], await request.post()
    bot = to_int(form.get("id"))
    if not await P().fetchval("SELECT 1 FROM forum_bots WHERE bot_id=$1 AND owner_id=$2", bot, me):
        raise FErr(404, "not_found", "Бот не найден")
    banner = form.get("kind") == "banner"
    if form.get("remove"):
        data = mime = None
    elif banner:
        f = form.get("file")
        if f is None or not hasattr(f, "file"):
            raise FErr(400, "no_file", "Файл не выбран")
        try:
            data, mime = F.bm.banner_media(f.file.read(), getattr(f, "content_type", "") or "", img_max=F.IMG_MAX)
        except F.bm.ApiError:
            raise FErr(400, "bad_image", "Нужна картинка до 4 МБ (JPEG, PNG, WebP) или видео MP4/WebM до 8 МБ")
    else:
        data, mime = await F._read_image(request, "file")
    col = "banner" if banner else "avatar"           # только эти два значения
    await P().execute(f"UPDATE users SET {col}_data=$2, {col}_mime=$3 WHERE user_id=$1", bot, data, mime)
    return J({"ok": True})


_wait = {}      # id нажатия -> (бот, future с ответом answerCallbackQuery)


def _markup(raw):
    """reply_markup как в Telegram -> очищенный список рядов, None если формат неверный."""
    try:
        m = json.loads(raw) if isinstance(raw, str) else raw
        rows = []
        for row in m["inline_keyboard"][:10]:
            out = []
            for b in row[:8]:
                t, cb, url = str(b["text"])[:64], b.get("callback_data"), str(b.get("url") or "")
                if cb is not None and len(str(cb).encode()) <= 64:
                    out.append({"text": t, "callback_data": str(cb)})
                elif url.startswith("https://"):
                    out.append({"text": t, "url": url[:512]})
                else:
                    return None
            rows.append(out)
        return rows
    except (ValueError, TypeError, KeyError, AttributeError):
        return None


async def keyboards(ids):
    rows = await P().fetch("SELECT msg_id,markup FROM forum_bot_kb WHERE msg_id=ANY($1::bigint[])", ids)
    return {r["msg_id"]: json.loads(r["markup"]) for r in rows}


@api
async def a_callback(request):
    me, d = request["fuid"], await jbody(request)
    mid, data = to_int(d.get("msg_id")), str(d.get("data"))
    r = await P().fetchrow("SELECT bot_id,user_id,markup FROM forum_bot_kb WHERE msg_id=$1", mid)
    gid = r["user_id"] if r and mid < 0 else None
    if gid:
        import forum_groups
        await forum_groups.ctx(me, gid, "see")
    if not r or (not gid and r["user_id"] != me) or not any(b.get("callback_data") == data for row in json.loads(r["markup"]) for b in row) or any(await F.bm.block_state(me, r["bot_id"])):
        raise FErr(404, "not_found", "Кнопка больше не работает")
    if not F.bm.rate_ok(("cb", me, r["bot_id"]), 1):
        raise FErr(429, "too_fast", "Не так быстро")
    return J(await _ask(r["bot_id"], me, mid, data, "cb", gid))


@api
async def a_access(request):
    """Пользователь сам подключает бота к своему аккаунту и сам отключает."""
    me = request["fuid"]
    if request.method == "POST":
        d = await jbody(request)
        if d.get("off"):
            await P().execute("DELETE FROM forum_bot_access WHERE user_id=$1", me)
            await P().execute("DELETE FROM forum_bot_updates WHERE conn=$1", me)
        else:
            found = await N.resolve(d.get("username"))
            bot = found and found["kind"] == "user" and await P().fetchval("SELECT bot_id FROM forum_bots WHERE bot_id=$1", found["id"])
            if not bot:
                raise FErr(404, "not_found", "Бот не найден")
            await P().execute("DELETE FROM forum_bot_updates WHERE conn=$1", me)
            await P().execute("INSERT INTO forum_bot_access(user_id,bot_id,can_reply) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET bot_id=$2,can_reply=$3", me, bot, d.get("reply") is True)
    r = await P().fetchrow("SELECT bot_id,can_reply FROM forum_bot_access WHERE user_id=$1", me)
    name = await N.get("user", r["bot_id"]) if r else ""
    return J({"bot": name, "reply": bool(r and r["can_reply"])})


async def _updates(rows):
    import forum_botmore
    return await forum_botmore.enrich([_update(r) for r in rows])


def _update(r):
    if r["kind"] == "ev":
        e = json.loads(r["text"])
        return {"update_id": r["id"], e["key"]: e["body"]}
    u, chat = {"id": r["user_id"]}, {"id": r["user_id"]}
    msg = {"message_id": r["msg_id"], "from": u, "chat": chat, "date": int(r["at"].timestamp())}
    if r["kind"] == "cb":
        if r["conn"]:
            chat = {"id": -r["conn"], "type": "group"}
        return {"update_id": r["id"], "callback_query": {"id": str(r["id"]), "from": u, "data": r["text"], "message": {"message_id": abs(r["msg_id"]), "chat": chat}}}
    if r["kind"] == "inline":
        return {"update_id": r["id"], "inline_query": {"id": str(r["id"]), "from": u, "query": r["text"]}}
    if r["kind"] in ("group", "gfile"):
        msg["chat"] = {"id": -r["conn"], "type": "group"}
    if r["kind"] in ("file", "gfile"):
        msg.update(json.loads(r["text"]))
    elif r["msg_id"] == -1:
        msg["web_app_data"] = {"data": r["text"]}
    else:
        msg["text"] = r["text"]
    if r["kind"] == "biz":
        msg["business_connection_id"] = str(r["conn"])
        return {"update_id": r["id"], "business_message": msg}
    return {"update_id": r["id"], "message": msg}


async def on_file(user, bot, mid, caption, name, mime):
    """Пользователь прислал боту фото или файл."""
    if not await P().fetchval("SELECT 1 FROM forum_bots WHERE bot_id=$1", bot):
        return
    await P().execute("INSERT INTO forum_bot_chats(bot_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING", bot, user)
    info = {"caption": caption, "document": {"file_name": name, "mime_type": mime}}
    await P().execute("INSERT INTO forum_bot_updates(bot_id,user_id,msg_id,text,kind) VALUES($1,$2,$3,$4,'file')", bot, user, mid, json.dumps(info, ensure_ascii=False))


async def _deliver(http, b, busy, later):
    bot = b["bot_id"]
    try:
        if not F.lp_url_ok(b["webhook"]):
            raise OSError("bad url")
        for r in await P().fetch("SELECT * FROM forum_bot_updates WHERE bot_id=$1 ORDER BY id LIMIT 100", bot):
            async with http.post(b["webhook"], json=(await _updates([r]))[0], headers={"X-Bazar-Bot-Api-Secret-Token": b["secret"]}, allow_redirects=False) as res:
                if res.status // 100 != 2:
                    raise OSError("bad status")
            await P().execute("DELETE FROM forum_bot_updates WHERE id=$1", r["id"])
    except Exception:
        later[bot] = time.monotonic() + 15
    finally:
        busy.discard(bot)


async def webhook_loop():
    busy, later, tasks = set(), {}, set()
    conn = aiohttp.TCPConnector(resolver=F._SafeResolver())
    async with aiohttp.ClientSession(connector=conn, timeout=aiohttp.ClientTimeout(total=10)) as http:
        while True:
            await asyncio.sleep(1)
            try:
                rows = await P().fetch("SELECT bot_id,webhook,secret FROM forum_bots b WHERE webhook<>'' AND EXISTS(SELECT 1 FROM forum_bot_updates u WHERE u.bot_id=b.bot_id)")
            except Exception:
                continue
            for b in rows:
                if b["bot_id"] not in busy and later.get(b["bot_id"], 0) < time.monotonic():
                    busy.add(b["bot_id"])
                    t = asyncio.create_task(_deliver(http, b, busy, later))
                    tasks.add(t)
                    t.add_done_callback(tasks.discard)


@api
async def a_keyboard(request):
    raw = await P().fetchval("SELECT kb FROM forum_bot_chats WHERE bot_id=$1 AND user_id=$2", to_int(request.query.get("id")), request["fuid"])
    return J({"keyboard": json.loads(raw) if raw else []})


async def on_group(gid, sender, mid, text, reply_author, attach=None):
    """Бот-админ видит все сообщения, обычный — только команды, упоминания и ответы на его сообщения."""
    if is_bot(sender):                             # сообщения ботов не доставляем, чтобы боты не зациклились
        return
    for r in await P().fetch("SELECT b.bot_id,m.role FROM forum_group_members m JOIN forum_bots b ON b.bot_id=m.user_id WHERE m.group_id=$1", gid):
        bot, full = r["bot_id"], r["role"] == "admin"
        if not full and not (text or attach):
            continue
        words = (text or "").lower().split()
        at = "@" + str(await N.get("user", bot)).lower()
        command = bool(words) and words[0].startswith("/") and ("@" not in words[0] or words[0].endswith(at))
        if full or command or at in words or reply_author == bot:
            body, kind = text or "", "group"
            if attach:
                body, kind = json.dumps({"caption": text, "document": {"file_name": attach[1], "mime_type": attach[0]}}, ensure_ascii=False), "gfile"
            await P().execute("INSERT INTO forum_bot_updates(bot_id,user_id,msg_id,text,kind,conn) VALUES($1,$2,$3,$4,$5,$6)", bot, sender, mid, body, kind, gid)
            await P().execute("DELETE FROM forum_bot_updates WHERE at < now() - interval '1 day'")


async def _ask(bot, user, msg_id, text, kind, conn=None):
    """Отдаёт боту событие и до 8 секунд ждёт его ответ."""
    uid = await P().fetchval("INSERT INTO forum_bot_updates(bot_id,user_id,msg_id,text,kind,conn) VALUES($1,$2,$3,$4,$5,$6) RETURNING id", bot, user, msg_id, text, kind, conn)
    fut = asyncio.get_running_loop().create_future()
    _wait[str(uid)] = (bot, fut)
    try:
        return await asyncio.wait_for(fut, 8)
    except asyncio.TimeoutError:
        return {}
    finally:
        _wait.pop(str(uid), None)


@api
async def a_inline(request):
    me = request["fuid"]
    found = await N.resolve(request.query.get("bot"))
    bot = found and found["kind"] == "user" and await P().fetchval("SELECT bot_id FROM forum_bots WHERE bot_id=$1", found["id"])
    if not bot or any(await F.bm.block_state(me, bot)) or not F.bm.rate_ok(("inline", me), 0.6):
        return J({"results": []})
    return J({"results": (await _ask(bot, me, 0, str(request.query.get("q") or "")[:256], "inline")).get("results", [])})


def sign_init_data(token, user):
    """initData с той же подписью, что у Telegram Mini Apps: HMAC-SHA256 ключом от токена бота."""
    data = {"auth_date": str(int(time.time())), "user": json.dumps(user, ensure_ascii=False, separators=(",", ":"))}
    key = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    check = "\n".join(f"{k}={data[k]}" for k in sorted(data))
    data["hash"] = hmac.new(key, check.encode(), hashlib.sha256).hexdigest()
    return urlencode(data)


@api
async def a_app(request):
    me = request["fuid"]
    d = await jbody(request) if request.method == "POST" else request.query
    bot = to_int(d.get("id"))
    r = await P().fetchrow("SELECT token,app_title,app_src FROM forum_bots WHERE bot_id=$1", bot)
    if not r or not r["app_src"] or any(await F.bm.block_state(me, bot)):
        return J({"src": ""})
    if request.method == "POST":                      # sendData из мини-приложения
        if not F.bm.rate_ok(("appdata", me, bot), 1):
            raise FErr(429, "too_fast", "Не так быстро")
        await P().execute("INSERT INTO forum_bot_chats(bot_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING", bot, me)
        await P().execute("INSERT INTO forum_bot_updates(bot_id,user_id,msg_id,text) VALUES($1,$2,-1,$3)", bot, me, str(d.get("data") or "")[:4096])
        return J({"ok": True})
    u = (await F.users_map([me]))[me]
    user = {"id": me, "first_name": u["name"], "username": u["username"]}
    return J({"title": r["app_title"], "src": r["app_src"], "init_data": sign_init_data(r["token"], user)})


SDK = """(function(init){
  if(init===null){var m=/tgWebAppData=([^&]*)/.exec(location.hash);init=m?decodeURIComponent(m[1]):''}
  var q=new URLSearchParams(init),user=null;try{user=JSON.parse(q.get('user'))}catch(e){}
  var send=function(t,d){parent.postMessage({bazar:t,data:d},'*')};
  var W={initData:init,initDataUnsafe:{user:user,auth_date:+q.get('auth_date'),hash:q.get('hash')},
    ready:function(){},expand:function(){},close:function(){send('close')},sendData:function(d){send('data',String(d))}};
  window.BAZAR={WebApp:W};window.Telegram={WebApp:W};
})"""


async def a_sdk(request):
    return web.Response(text=SDK + "(null);", content_type="application/javascript")


async def a_botapi(request):
    def fail(code, text):
        return web.json_response({"ok": False, "error_code": code, "description": text}, status=code)

    bot = await P().fetchval("SELECT bot_id FROM forum_bots WHERE token=$1", request.match_info["token"].removeprefix("bot"))   # и /bot<токен>/, как в Telegram
    if not bot:
        return fail(401, "Unauthorized")
    d = dict(request.query)
    if request.method == "POST":
        try:
            d.update(await (request.json() if request.content_type == "application/json" else request.clone(client_max_size=11 * 1024 * 1024).post()))
        except (ValueError, TypeError):
            return fail(400, "Bad Request")
    method = request.match_info["method"]
    import forum_botadmin                             # права в чатах
    import forum_botmore
    res = await forum_botmore.handle(bot, method, d)
    if res is not None:
        return res
    res = await forum_botadmin.handle(bot, method, d)
    if res is not None:
        return res
    if method == "getMe":
        return web.json_response({"ok": True, "result": {"id": bot, "is_bot": True, "username": await N.get("user", bot)}})
    if method == "getUpdates":
        if await P().fetchval("SELECT webhook FROM forum_bots WHERE bot_id=$1", bot):
            return fail(409, "Conflict: call deleteWebhook first")
        offset, wait = to_int(d.get("offset")), max(0, min(to_int(d.get("timeout")), 25))
        if offset:
            await P().execute("DELETE FROM forum_bot_updates WHERE bot_id=$1 AND id<$2", bot, offset)
        for i in range(wait + 1):
            rows = await P().fetch("SELECT * FROM forum_bot_updates WHERE bot_id=$1 ORDER BY id LIMIT 100", bot)
            if rows or i == wait:
                break
            await asyncio.sleep(1)
        return web.json_response({"ok": True, "result": await _updates(rows)})
    kb = rk = None
    if d.get("reply_markup"):
        try:
            m = d["reply_markup"]
            m = json.loads(m) if isinstance(m, str) else m
            if m.get("remove_keyboard"):
                rk = []
            elif "keyboard" in m:
                rk = [[str(b["text"] if isinstance(b, dict) else b)[:64] for b in row[:6]] for row in m["keyboard"][:8]]
            else:
                kb = _markup(m)
        except (ValueError, TypeError, KeyError, AttributeError):
            pass
        if kb is None and rk is None:
            return fail(400, "Bad Request: invalid reply_markup")

    async def save_kb(mid, chat):
        if kb:
            await P().execute("INSERT INTO forum_bot_kb(msg_id,bot_id,user_id,markup) VALUES($1,$2,$3,$4) ON CONFLICT(msg_id) DO UPDATE SET markup=$4",
                              mid, bot, chat, json.dumps(kb, ensure_ascii=False))
        else:
            await P().execute("DELETE FROM forum_bot_kb WHERE msg_id=$1", mid)

    if method == "setWebhook":
        url, secret = str(d.get("url") or ""), str(d.get("secret_token") or "")[:256]
        if not url.startswith("https://") or not F.lp_url_ok(url) or not secret.isascii() or not secret.isprintable():
            return fail(400, "Bad Request: invalid url or secret_token")
        await P().execute("UPDATE forum_bots SET webhook=$2, secret=$3 WHERE bot_id=$1", bot, url[:512], secret)
        return web.json_response({"ok": True, "result": True})
    if method == "deleteWebhook":
        await P().execute("UPDATE forum_bots SET webhook='' WHERE bot_id=$1", bot)
        return web.json_response({"ok": True, "result": True})
    gid = -to_int(d.get("chat_id")) if to_int(d.get("chat_id")) < 0 else 0
    if gid and method in ("getFile", "editMessageText", "editMessageReplyMarkup", "deleteMessage", "sendPhoto", "sendDocument"):
        import forum_groups
        try:
            c = await forum_groups.ctx(bot, gid, "post" if method.startswith("send") else "see")
        except FErr:
            return fail(403, "Forbidden: bot is not a member or cannot post")
        if not c.member:
            return fail(403, "Forbidden: bot is not a member")
    if gid and method == "getFile":
        # только то, что боту и так видно: своё, упоминания, команды и ответы ему
        at = "%@" + str(await N.get("user", bot)).replace("_", "\\_") + "%"
        r = await P().fetchrow("SELECT file_data FROM forum_group_msgs WHERE id=$1 AND group_id=$2 AND file_data IS NOT NULL AND (sender_id=$3 OR body ILIKE $4 OR body LIKE '/%' "
                               "OR reply_to IN (SELECT id FROM forum_group_msgs WHERE group_id=$2 AND sender_id=$3))", to_int(d.get("message_id")), gid, bot, at)
        if not r:
            return fail(400, "Bad Request: file not found")
        return web.Response(body=bytes(r["file_data"]), content_type="application/octet-stream", headers={"Content-Disposition": "attachment"})
    if gid and method in ("editMessageText", "editMessageReplyMarkup", "deleteMessage"):
        mid = to_int(d.get("message_id"))
        if not await P().fetchval("SELECT 1 FROM forum_group_msgs WHERE id=$1 AND group_id=$2 AND sender_id=$3", mid, gid, bot):
            return fail(400, "Bad Request: message not found")
        if method == "deleteMessage":
            await P().execute("DELETE FROM forum_bot_kb WHERE msg_id=$1", -mid)
            await P().execute("DELETE FROM forum_group_msgs WHERE id=$1", mid)
        else:
            if method == "editMessageText":
                text = str(d.get("text") or "").strip()[:4000]
                if not text:
                    return fail(400, "message text is empty")
                await P().execute("UPDATE forum_group_msgs SET body=$2,edited_at=now() WHERE id=$1", mid, text)
            await save_kb(-mid, gid)
        return web.json_response({"ok": True, "result": True})
    if method == "getFile":
        r = await P().fetchrow("SELECT file_data,file_mime FROM direct_messages WHERE id=$1 AND (sender_id=$2 OR recipient_id=$2) AND file_data IS NOT NULL",
                               to_int(d.get("message_id")), bot)
        if not r:
            return fail(400, "Bad Request: file not found")
        return web.Response(body=bytes(r["file_data"]), content_type="application/octet-stream", headers={"Content-Disposition": "attachment"})
    if method in ("sendPhoto", "sendDocument"):
        chat = to_int(d.get("chat_id"))
        f = d.get("photo" if method == "sendPhoto" else "document")
        if not isinstance(f, web.FileField):
            return fail(400, "Bad Request: send the file as multipart/form-data")
        data = f.file.read(10 * 1024 * 1024 + 1)
        if not data or len(data) > 10 * 1024 * 1024:
            return fail(400, "Bad Request: file is empty or larger than 10 MB")
        mime = "application/octet-stream"
        if method == "sendPhoto":
            mime = next((t for sig, t in ((b"\xff\xd8\xff", "image/jpeg"), (b"\x89PNG", "image/png"), (b"GIF8", "image/gif")) if data.startswith(sig)), "")
            if not mime:
                return fail(400, "Bad Request: photo must be JPEG, PNG or GIF")
        if gid:
            try:
                pause = await forum_botadmin.send_check(bot, c)
            except FErr as e:
                return fail(e.status, e.msg)
            if not F.bm.rate_ok(("botgroup", bot, gid), pause):
                return fail(429, "Too Many Requests")
            mid = await P().fetchval("INSERT INTO forum_group_msgs(group_id,sender_id,body,file_data,file_mime,file_name,file_size) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
                                     gid, bot, str(d.get("caption") or "")[:1000], data, mime, str(f.filename or "file")[:120], len(data))
            await save_kb(-mid, gid)
            return web.json_response({"ok": True, "result": {"message_id": mid, "chat": {"id": -gid}}})
        if not await P().fetchval("SELECT 1 FROM forum_bot_chats WHERE bot_id=$1 AND user_id=$2", bot, chat) or any(await F.bm.block_state(bot, chat)):
            return fail(403, "Forbidden: the user has not started the bot or blocked it")
        if not F.bm.rate_ok(("botsend", bot, chat), 1):
            return fail(429, "Too Many Requests")
        name, cap = str(f.filename or "file")[:120], str(d.get("caption") or "")[:1000]
        mid = await P().fetchval("INSERT INTO direct_messages(sender_id,recipient_id,body,file_data,file_mime,file_name,file_size) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
                                 bot, chat, cap, data, mime, name, len(data))
        await save_kb(mid, chat)
        F.push_dm_all(bot, chat, None, cap, name, mime)
        return web.json_response({"ok": True, "result": {"message_id": mid, "chat": {"id": chat}}})
    if method == "answerInlineQuery":
        w = _wait.get(str(d.get("inline_query_id")))
        try:
            res = d.get("results")
            res = json.loads(res) if isinstance(res, str) else res
            res = [{"title": str(x["title"])[:80], "text": str(x["text"])[:2000]} for x in res[:10]]
        except (ValueError, TypeError, KeyError):
            return fail(400, "Bad Request: invalid results")
        if not w or w[0] != bot or w[1].done():
            return fail(400, "Bad Request: query is too old")
        w[1].set_result({"results": res})
        return web.json_response({"ok": True, "result": True})
    if method == "sendMessage" and to_int(d.get("chat_id")) < 0:
        import forum_groups
        gid, text = -to_int(d.get("chat_id")), str(d.get("text") or "").strip()[:4000]
        if not text or rk is not None:
            return fail(400, "Bad Request: text and inline buttons only")
        try:
            c = await forum_groups.ctx(bot, gid, "post")
        except FErr:
            return fail(403, "Forbidden: bot is not a member or cannot post")
        if not c.member:
            return fail(403, "Forbidden: bot is not a member")
        try:
            pause = await forum_botadmin.send_check(bot, c)
        except FErr as e:
            return fail(e.status, e.msg)
        if not F.bm.rate_ok(("botgroup", bot, gid), pause):
            return fail(429, "Too Many Requests")
        reply_to = await P().fetchval("SELECT id FROM forum_group_msgs WHERE id=$1 AND group_id=$2", to_int(d.get("reply_to_message_id")), gid)
        mid = await P().fetchval("INSERT INTO forum_group_msgs(group_id,sender_id,body,reply_to) VALUES($1,$2,$3,$4) RETURNING id", gid, bot, text, reply_to)
        await save_kb(-mid, gid)
        return web.json_response({"ok": True, "result": {"message_id": mid, "chat": {"id": -gid}, "text": text}})
    if method == "answerCallbackQuery":
        w = _wait.get(str(d.get("callback_query_id")))
        if not w or w[0] != bot or w[1].done():
            return fail(400, "Bad Request: query is too old")
        w[1].set_result({"text": str(d.get("text") or "")[:200], "alert": str(d.get("show_alert")).lower() == "true"})
        return web.json_response({"ok": True, "result": True})
    if method in ("editMessageText", "editMessageReplyMarkup", "deleteMessage"):
        mid = to_int(d.get("message_id"))
        chat = await P().fetchval("SELECT recipient_id FROM direct_messages WHERE id=$1 AND sender_id=$2", mid, bot)
        if not chat or chat != to_int(d.get("chat_id")):
            return fail(400, "Bad Request: message not found")
        if method == "deleteMessage":
            await P().execute("DELETE FROM forum_bot_kb WHERE msg_id=$1", mid)
            await P().execute("DELETE FROM direct_messages WHERE id=$1", mid)
        else:
            if method == "editMessageText":
                text = str(d.get("text") or "").strip()[:4000]
                if not text:
                    return fail(400, "message text is empty")
                await P().execute("UPDATE direct_messages SET body=$2,edited_at=now() WHERE id=$1", mid, text)
            await save_kb(mid, chat)
        return web.json_response({"ok": True, "result": True})
    if method == "sendMessage" and d.get("business_connection_id"):
        owner, chat, text = to_int(d.get("business_connection_id")), to_int(d.get("chat_id")), str(d.get("text") or "").strip()[:4000]
        if not text or kb:
            return fail(400, "Bad Request: text only")
        allowed = await P().fetchval("SELECT 1 FROM forum_bot_access WHERE user_id=$1 AND bot_id=$2 AND can_reply", owner, bot)
        recent = await P().fetchval("SELECT 1 FROM direct_messages WHERE sender_id=$1 AND recipient_id=$2 AND created_at > now() - interval '1 day' LIMIT 1", chat, owner)
        if not allowed or not recent or is_bot(chat) or chat == owner or any(await F.bm.block_state(owner, chat)):
            return fail(403, "Forbidden: no access to this chat")
        if not F.bm.rate_ok(("bizsend", owner, chat), 1):
            return fail(429, "Too Many Requests")
        return web.json_response({"ok": True, "result": {"message_id": await _say(owner, chat, text), "chat": {"id": chat}, "text": text}})
    if method == "sendMessage":
        chat, text = to_int(d.get("chat_id")), str(d.get("text") or "").strip()[:4000]
        if not text:
            return fail(400, "message text is empty")
        # писать можно только тем, кто сам написал боту и не заблокировал его
        if not await P().fetchval("SELECT 1 FROM forum_bot_chats WHERE bot_id=$1 AND user_id=$2", bot, chat) or any(await F.bm.block_state(bot, chat)):
            return fail(403, "Forbidden: the user has not started the bot or blocked it")
        if not F.bm.rate_ok(("botsend", bot, chat), 1):
            return fail(429, "Too Many Requests")
        mid = await _say(bot, chat, text)
        await P().execute("UPDATE direct_messages SET reply_to=(SELECT id FROM direct_messages WHERE id=$2 AND ((sender_id=$3 AND recipient_id=$4) OR (sender_id=$4 AND recipient_id=$3))) WHERE id=$1",
                          mid, to_int(d.get("reply_to_message_id")), bot, chat)
        await save_kb(mid, chat)
        if rk is not None:
            await P().execute("UPDATE forum_bot_chats SET kb=$3 WHERE bot_id=$1 AND user_id=$2", bot, chat, json.dumps(rk, ensure_ascii=False) if rk else "")
        return web.json_response({"ok": True, "result": {"message_id": mid, "chat": {"id": chat}, "text": text}})
    return fail(404, "Not Found")


async def a_docs(request):
    """Открытая документация: обычный HTML без скриптов, чтобы её читали и люди, и ИИ."""
    base = (os.getenv("FORUM_URL") or "").rstrip("/") or f"{request.headers.get('X-Forwarded-Proto', request.scheme)}://{request.host}"
    with open(os.path.join(os.path.dirname(__file__), "BOTS.md"), encoding="utf-8") as f:
        text = html.escape(f.read().replace("{BASE}", base), quote=False)
    return web.Response(content_type="text/html", charset="utf-8", text=
        '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="color-scheme" content="light dark"><title>BAZAR Bot API</title>'
        f'<pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-width:760px;margin:auto;padding:16px;font:15px/1.55 ui-monospace,monospace">{text}</pre></html>')


def install(r, A):
    r.add_get("/forum/botdocs", a_docs)
    r.add_get(A + "/bots/app", a_app)
    r.add_post(A + "/bots/app", a_app)
    r.add_get(A + "/bots/sdk", a_sdk)
    r.add_get("/forum/webapp.js", a_sdk)
    r.add_post(A + "/bots/callback", a_callback)
    r.add_get(A + "/bots/access", a_access)
    r.add_post(A + "/bots/access", a_access)
    r.add_get(A + "/bots/keyboard", a_keyboard)
    r.add_get(A + "/bots/inline", a_inline)
    r.add_get(A + "/bots", a_bots)
    r.add_post(A + "/bots", a_bots)
    r.add_post(A + "/bots/photo", a_bot_photo)
    r.add_get(A + "/bots/info", a_info)
    r.add_route("*", "/forum/botapi/{token}/{method}", a_botapi)
