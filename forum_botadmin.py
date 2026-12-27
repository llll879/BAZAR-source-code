"""Права ботов в чатах. Бот с ролью «админ» может всё, что может владелец чата (кроме действий против самого владельца)."""
import json

from aiohttp import web

import forum as F
import forum_groups as G
import forum_names as N
from forum import FErr, to_int

P = F.P

# методы, доступные любому боту-участнику; остальные из TABLE требуют роли админа
TABLE = {}


def method(name, admin=True):
    def deco(f):
        TABLE[name.lower()] = (f, admin)
        return f
    return deco


def _ok(result=True):
    return web.json_response({"ok": True, "result": result})


def _fail(code, text):
    return web.json_response({"ok": False, "error_code": code, "description": text}, status=code)


def _yes(v):
    return str(v).lower() in ("true", "1")


async def is_admin(bot, gid):
    return await P().fetchval("SELECT role FROM forum_group_members WHERE group_id=$1 AND user_id=$2", gid, bot) in ("admin", "owner")


async def send_check(bot, c):
    """Пауза между сообщениями бота в чате. Заглушённый бот писать не может (админов мут не касается)."""
    import forum_extra
    await forum_extra.guard(bot, c, slow=False)
    return 0.3 if c.admin else 3


async def _msg(gid, d):
    r = await P().fetchrow("SELECT id,sender_id,body,pinned_at FROM forum_group_msgs WHERE id=$1 AND group_id=$2", to_int(d.get("message_id")), gid)
    if not r:
        raise FErr(400, "bad", "message not found")
    return r


async def _target(c, gid, d):
    """Участник, над которым действует бот. Владельца тронуть нельзя."""
    uid = to_int(d.get("user_id"))
    role = await P().fetchval("SELECT role FROM forum_group_members WHERE group_id=$1 AND user_id=$2", gid, uid)
    if not role:
        raise FErr(400, "bad", "user is not a member")
    if role == "owner":
        raise FErr(403, "bad", "the owner cannot be changed")
    return uid, role


async def _people(rows):
    um = await F.users_map([r["user_id"] for r in rows])
    out = []
    for r in rows:
        u = um.get(r["user_id"]) or F.ghost(r["user_id"])
        out.append({"user": {"id": r["user_id"], "first_name": u["name"], "username": u["username"]}, "status": r["role"]})
    return out


# ---------------------------------------------------------------- информация
@method("getChat", admin=False)
async def get_chat(bot, c, gid, d):
    g = c.g
    res = {"id": -gid, "type": g["kind"], "title": g["title"], "description": g["descr"], "is_public": bool(g["is_public"]),
           "username": await N.get("group", gid)}
    if c.admin:
        res["invite_code"] = g["invite"]
    return _ok(res)


@method("getChatMemberCount", admin=False)
async def member_count(bot, c, gid, d):
    return _ok(await P().fetchval("SELECT count(*) FROM forum_group_members WHERE group_id=$1", gid))


@method("getChatMember", admin=False)
async def get_member(bot, c, gid, d):
    rows = await P().fetch("SELECT user_id,role FROM forum_group_members WHERE group_id=$1 AND user_id=$2", gid, to_int(d.get("user_id")))
    if not rows:
        return _fail(400, "Bad Request: user is not a member")
    return _ok((await _people(rows))[0])


@method("getChatMembers", admin=False)
async def get_members(bot, c, gid, d):
    rows = await P().fetch("SELECT user_id,role FROM forum_group_members WHERE group_id=$1 ORDER BY joined_at,user_id OFFSET $2 LIMIT 200",
                           gid, max(to_int(d.get("offset")), 0))
    return _ok(await _people(rows))


@method("getChatAdministrators", admin=False)
async def get_admins(bot, c, gid, d):
    rows = await P().fetch("SELECT user_id,role FROM forum_group_members WHERE group_id=$1 AND role IN ('owner','admin')", gid)
    return _ok(await _people(rows))


@method("getChatHistory")
async def history(bot, c, gid, d):
    lim = min(max(to_int(d.get("limit"), 50), 1), 100)
    before = to_int(d.get("before_message_id")) or 2 ** 62
    rows = await P().fetch("SELECT id,sender_id,body,created_at,reply_to,file_name,file_mime FROM forum_group_msgs "
                           "WHERE group_id=$1 AND id<$2 ORDER BY id DESC LIMIT $3", gid, before, lim)
    out = []
    for r in reversed(rows):
        m = {"message_id": r["id"], "from": {"id": r["sender_id"]}, "chat": {"id": -gid}, "date": int(r["created_at"].timestamp()), "text": r["body"]}
        if r["reply_to"]:
            m["reply_to_message_id"] = r["reply_to"]
        if r["file_mime"]:
            m["document"] = {"file_name": r["file_name"], "mime_type": r["file_mime"]}
        out.append(m)
    return _ok(out)


# ---------------------------------------------------------------- сообщения
@method("getFile")
async def get_file(bot, c, gid, d):
    r = await P().fetchrow("SELECT file_data FROM forum_group_msgs WHERE id=$1 AND group_id=$2 AND file_data IS NOT NULL", to_int(d.get("message_id")), gid)
    if not r:
        return _fail(400, "Bad Request: file not found")
    return web.Response(body=bytes(r["file_data"]), content_type="application/octet-stream", headers={"Content-Disposition": "attachment"})


@method("deleteMessage")
async def delete_message(bot, c, gid, d):
    mid = (await _msg(gid, d))["id"]
    await P().execute("DELETE FROM forum_bot_kb WHERE msg_id=$1", -mid)
    await P().execute("DELETE FROM forum_group_msgs WHERE id=$1", mid)
    return _ok()


@method("pinChatMessage")
async def pin(bot, c, gid, d):
    r = await _msg(gid, d)
    await G._no_call(r["id"])
    if not r["pinned_at"] and await P().fetchval("SELECT count(*) FROM forum_group_msgs WHERE group_id=$1 AND pinned_at IS NOT NULL", gid) >= G.MAX_PINS:
        return _fail(400, "Bad Request: too many pinned messages")
    await P().execute("UPDATE forum_group_msgs SET pinned_at=now() WHERE id=$1", r["id"])
    return _ok()


@method("unpinChatMessage")
async def unpin(bot, c, gid, d):
    await P().execute("UPDATE forum_group_msgs SET pinned_at=NULL WHERE id=$1", (await _msg(gid, d))["id"])
    return _ok()


@method("unpinAllChatMessages")
async def unpin_all(bot, c, gid, d):
    await P().execute("UPDATE forum_group_msgs SET pinned_at=NULL WHERE group_id=$1", gid)
    return _ok()


@method("setMessageReaction", admin=False)
async def react(bot, c, gid, d):
    mid = (await _msg(gid, d))["id"]
    emoji = str(d.get("emoji") or "").strip()
    if emoji and not await F.reaction_ok(emoji):
        return _fail(400, "Bad Request: bad emoji")
    await F.toggle_reaction("forum_group_rx", mid, bot, "")
    if emoji:
        await F.toggle_reaction("forum_group_rx", mid, bot, emoji)
    return _ok()


@method("sendChatAction", admin=False)
async def chat_action(bot, c, gid, d):
    import time
    if not c.can_post:
        return _fail(403, "Forbidden: bot cannot post")
    G._gtyping[(gid, bot)] = (time.monotonic(), "typ")
    return _ok()


async def _post(bot, c, gid):
    if not c.can_post:
        raise FErr(403, "bad", "bot cannot post")
    if not F.bm.rate_ok(("botgroup", bot, gid), await send_check(bot, c)):
        raise FErr(429, "bad", "Too Many Requests")


@method("sendSticker", admin=False)
async def send_sticker(bot, c, gid, d):
    st = await G._sticker_for_send(to_int(d.get("sticker_id")))
    await _post(bot, c, gid)
    mid = await P().fetchval("INSERT INTO forum_group_msgs(group_id,sender_id,body,sticker_id) VALUES($1,$2,'',$3) RETURNING id", gid, bot, st["id"])
    return _ok({"message_id": mid, "chat": {"id": -gid}})


@method("sendPoll", admin=False)
async def send_poll(bot, c, gid, d):
    q = " ".join(str(d.get("question") or "").split())[:G.POLL_Q_MAX]
    raw = d.get("options")
    raw = json.loads(raw) if isinstance(raw, str) else raw
    opts = [" ".join(str(x).split())[:G.POLL_OPT_MAX] for x in raw] if isinstance(raw, list) else []
    opts = list(dict.fromkeys(o for o in opts if o))
    if not q or not G.POLL_MIN <= len(opts) <= G.POLL_MAX:
        return _fail(400, "Bad Request: need a question and 2-6 different options")
    G.check_text(q + " " + " ".join(opts))
    await _post(bot, c, gid)
    async with P().acquire() as con:
        async with con.transaction():
            mid = await con.fetchval("INSERT INTO forum_group_msgs(group_id,sender_id,body) VALUES($1,$2,$3) RETURNING id", gid, bot, "📊 " + q)
            await con.execute("INSERT INTO forum_polls(msg_id,question,options,anonymous,multiple) VALUES($1,$2,$3,$4,$5)",
                              mid, q, json.dumps(opts, ensure_ascii=False), _yes(d.get("is_anonymous")), _yes(d.get("allows_multiple_answers")))
    return _ok({"message_id": mid, "chat": {"id": -gid}})


@method("stopPoll")
async def stop_poll(bot, c, gid, d):
    mid = (await _msg(gid, d))["id"]
    await P().execute("UPDATE forum_polls SET closes_at=now() WHERE msg_id=$1 AND (closes_at IS NULL OR closes_at>now())", mid)
    return _ok()


# ---------------------------------------------------------------- участники
@method("addChatMember")
async def add_member(bot, c, gid, d):
    uid = to_int(d.get("user_id"))
    # настройки конфиденциальности и чёрный список действуют и для ботов
    if not await P().fetchval("SELECT 1 FROM users WHERE user_id=$1 AND user_id>0", uid) or not await G._can_dm(bot, uid, "groups"):
        return _fail(403, "Forbidden: this user cannot be added")
    if await P().fetchval("SELECT count(*) FROM forum_group_members WHERE group_id=$1", gid) >= G.MAX_MEMBERS:
        return _fail(400, "Bad Request: chat is full")
    await P().execute("INSERT INTO forum_group_members(group_id,user_id,last_read) VALUES($1,$2,COALESCE((SELECT max(id) FROM forum_group_msgs WHERE group_id=$1),0)) "
                      "ON CONFLICT DO NOTHING", gid, uid)
    import forum_botmore
    await forum_botmore.member_event(gid, bot, uid, True)
    return _ok()


@method("kickChatMember")
async def kick(bot, c, gid, d):
    uid, _ = await _target(c, gid, d)
    await P().execute("DELETE FROM forum_group_members WHERE group_id=$1 AND user_id=$2", gid, uid)
    import forum_botmore
    await forum_botmore.member_event(gid, bot, uid, False)
    return _ok()


@method("restrictChatMember")
async def restrict(bot, c, gid, d):
    uid, role = await _target(c, gid, d)
    mins = min(max(to_int(d.get("minutes")), 0), 525600)
    if role == "admin":
        return _fail(400, "Bad Request: demote the admin first")
    if mins:
        await P().execute("INSERT INTO forum_group_mutes VALUES($1,$2,now()+make_interval(mins=>$3)) "
                          "ON CONFLICT(group_id,user_id) DO UPDATE SET until=EXCLUDED.until", gid, uid, mins)
    else:
        await P().execute("DELETE FROM forum_group_mutes WHERE group_id=$1 AND user_id=$2", gid, uid)
    return _ok()


@method("promoteChatMember")
async def promote(bot, c, gid, d):
    uid, _ = await _target(c, gid, d)
    role = "admin" if _yes(d.get("is_admin", True)) else "member"
    await P().execute("UPDATE forum_group_members SET role=$3 WHERE group_id=$1 AND user_id=$2", gid, uid, role)
    return _ok()


# ---------------------------------------------------------------- сам чат
@method("leaveChat", admin=False)
async def leave(bot, c, gid, d):
    await P().execute("DELETE FROM forum_group_members WHERE group_id=$1 AND user_id=$2", gid, bot)
    return _ok()


@method("setChatTitle")
async def set_title(bot, c, gid, d):
    title = str(d.get("title") or "").strip()[:G.TITLE_MAX]
    if not title:
        return _fail(400, "Bad Request: title is empty")
    await P().execute("UPDATE forum_groups SET title=$2 WHERE id=$1", gid, title)
    return _ok()


@method("setChatDescription")
async def set_descr(bot, c, gid, d):
    await P().execute("UPDATE forum_groups SET descr=$2 WHERE id=$1", gid, str(d.get("description") or "").strip()[:G.DESCR_MAX])
    return _ok()


@method("setChatPhoto")
async def set_photo(bot, c, gid, d):
    f = d.get("photo")
    if not isinstance(f, web.FileField):
        return _fail(400, "Bad Request: send the file as multipart/form-data")
    data = f.file.read(F.IMG_MAX + 1)
    mime = G._img_mime(data)
    if not data or len(data) > F.IMG_MAX or not mime or not mime.startswith("image/"):
        return _fail(400, "Bad Request: need an image up to 4 MB")
    await P().execute("UPDATE forum_groups SET avatar_data=$2,avatar_mime=$3 WHERE id=$1", gid, data, mime)
    return _ok()


@method("deleteChatPhoto")
async def delete_photo(bot, c, gid, d):
    await P().execute("UPDATE forum_groups SET avatar_data=NULL,avatar_mime=NULL WHERE id=$1", gid)
    return _ok()


@method("setChatPublic")
async def set_public(bot, c, gid, d):
    if c.g["board_id"]:
        return _fail(400, "Bad Request: section chats are always public")
    public = _yes(d.get("is_public"))
    await P().execute("UPDATE forum_groups SET is_public=$2 WHERE id=$1", gid, public)
    if not public:
        await N.put("group", gid, "")
    return _ok()


@method("setChatUsername")
async def set_username(bot, c, gid, d):
    name = str(d.get("username") or "").strip()
    if name:
        if not c.g["is_public"]:
            return _fail(400, "Bad Request: only public chats have a username")
        name = await N.check(name, "group", gid)
    await N.put("group", gid, name)
    return _ok()


@method("exportChatInviteLink")
async def new_invite(bot, c, gid, d):
    import secrets
    code = secrets.token_hex(5)
    await P().execute("UPDATE forum_groups SET invite=$2 WHERE id=$1", gid, code)
    return _ok(code)


@method("setChatSlowModeDelay")
async def slow_mode(bot, c, gid, d):
    sec = to_int(d.get("seconds"), -1)
    if sec not in (0, 10, 30, 60, 300, 900, 3600):
        return _fail(400, "Bad Request: seconds must be 0, 10, 30, 60, 300, 900 or 3600")
    await P().execute("UPDATE forum_groups SET slow=$2 WHERE id=$1", gid, sec)
    return _ok()


@method("deleteChat")
async def delete_chat(bot, c, gid, d):
    await P().execute("DELETE FROM forum_groups WHERE id=$1", gid)
    await N.drop("group", gid)
    return _ok()


# ---------------------------------------------------------------- личный чат с ботом
async def _private(bot, name, chat, d):
    """Удаление, закреп и реакции на любые сообщения в диалоге пользователя с ботом."""
    mid = to_int(d.get("message_id"))
    if not await P().fetchval("SELECT 1 FROM direct_messages WHERE id=$1 AND deal_id IS NULL AND "
                              "((sender_id=$2 AND recipient_id=$3) OR (sender_id=$3 AND recipient_id=$2))", mid, bot, chat):
        return _fail(400, "Bad Request: message not found")
    if name == "deletemessage":
        await P().execute("DELETE FROM forum_bot_kb WHERE msg_id=$1", mid)
        await P().execute("DELETE FROM direct_messages WHERE id=$1", mid)
    elif name == "pinchatmessage":
        await P().execute("UPDATE direct_messages SET pinned_at=now() WHERE id=$1", mid)
    elif name == "unpinchatmessage":
        await P().execute("UPDATE direct_messages SET pinned_at=NULL WHERE id=$1", mid)
    else:
        emoji = str(d.get("emoji") or "").strip()
        if emoji and not await F.reaction_ok(emoji):
            return _fail(400, "Bad Request: bad emoji")
        await F.toggle_reaction("forum_msg_reactions", mid, bot, "")
        if emoji:
            await F.toggle_reaction("forum_msg_reactions", mid, bot, emoji)
    return _ok()


async def handle(bot, name, d):
    """Ответ Bot API или None, если метод обрабатывается обычным путём."""
    name, chat = name.lower(), to_int(d.get("chat_id"))
    if chat > 0 and name in ("deletemessage", "pinchatmessage", "unpinchatmessage", "setmessagereaction"):
        return await _private(bot, name, chat, d)
    if chat >= 0 or name not in TABLE:
        return None
    f, admin = TABLE[name]
    gid = -chat
    try:
        c = await G.ctx(bot, gid, "see")
        if not c.member:
            return _fail(403, "Forbidden: bot is not a member")
        if admin and not c.admin:
            if name in ("getfile", "deletemessage"):        # обычный бот: прежние ограниченные права
                return None
            return _fail(403, "Forbidden: make the bot an admin of the chat")
        return await f(bot, c, gid, d)
    except FErr as e:
        return _fail(e.status, e.msg)
    except (ValueError, TypeError):
        return _fail(400, "Bad Request")
