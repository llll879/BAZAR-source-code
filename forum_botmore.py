"""Остальное из привычного Bot API: команды меню, медиа, пересылка, события, имена отправителей."""
import html
import json
import logging
import random
import re
import time

import forum as F
import forum_bots as B
import forum_botadmin as A
import forum_groups as G
from forum import FErr, to_int

P = F.P
_ok, _fail = A._ok, A._fail
MEDIA = ("sendaudio", "sendvideo", "sendanimation", "sendvoice", "sendvideonote")
SEND = MEDIA + ("senddice", "sendlocation", "sendcontact", "sendsticker", "forwardmessage", "copymessage")
COLS = "body,file_data,file_mime,file_name,file_size,voice_dur,voice_wave"


def html_to_md(t):
    """parse_mode=HTML -> разметка BAZAR."""
    for tags, mark in (("b|strong", "**"), ("i|em", "*"), ("u|ins", "__"), ("s|strike|del", "~~"), ("tg-spoiler", "||"), ("code", "`"), ("pre", "```")):
        t = re.sub(rf"</?(?:{tags})(?:\s[^>]*)?>", mark, t)
    t = re.sub(r'<a\s+href="([^"]+)"\s*>(.*?)</a>', r"[\2](\1)", t, flags=re.S)
    return html.unescape(t)


async def _own_group(bot, gid):
    c = await G.ctx(bot, gid, "see")
    if not c.member:
        raise FErr(403, "bad", "bot is not a member")
    return c


async def _private_ok(bot, chat):
    if not await P().fetchval("SELECT 1 FROM forum_bot_chats WHERE bot_id=$1 AND user_id=$2", bot, chat) or any(await F.bm.block_state(bot, chat)):
        raise FErr(403, "bad", "the user has not started the bot or blocked it")


async def _source(bot, d):
    """Сообщение для пересылки: только из чата, который бот вправе читать."""
    src, mid = to_int(d.get("from_chat_id")), to_int(d.get("message_id"))
    if src < 0:
        c = await _own_group(bot, -src)
        r = await P().fetchrow(f"SELECT {COLS},sender_id,sticker_id FROM forum_group_msgs WHERE id=$1 AND group_id=$2", mid, -src)
        # обычный бот пересылает только своё: чужие сообщения видит только админ
        if r and r["sender_id"] != bot and not c.admin:
            r = None
    else:
        r = await P().fetchrow(f"SELECT {COLS},sender_id,(SELECT sticker_id FROM forum_msg_stickers WHERE msg_id=direct_messages.id) sticker_id "
                               "FROM direct_messages WHERE id=$1 AND deal_id IS NULL AND ((sender_id=$2 AND recipient_id=$3) OR (sender_id=$3 AND recipient_id=$2))", mid, bot, src)
    if not r:
        raise FErr(400, "bad", "message not found")
    return r


def _payload(name, d):
    """Что положить в новое сообщение."""
    m = {"body": str(d.get("caption") or "")[:1000], "file_data": None, "file_mime": None, "file_name": None, "file_size": None,
         "voice_dur": None, "voice_wave": None, "sticker_id": None, "fwd": None}
    if name == "senddice":
        v = random.randint(1, 6)
        m["body"] = "🎲 " + str(v)
        m["dice"] = v
    elif name == "sendlocation":
        lat, lon = float(d.get("latitude")), float(d.get("longitude"))
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError
        m["body"] = f"📍 {lat}, {lon}\nhttps://www.openstreetmap.org/?mlat={lat}&mlon={lon}#map=16/{lat}/{lon}"
    elif name == "sendcontact":
        m["body"] = f"👤 {str(d.get('first_name') or '')[:64]} {str(d.get('phone_number') or '')[:32]}".strip()
    elif name in MEDIA:
        field = {"sendvideonote": "video_note"}.get(name, name[4:])
        f = d.get(field)
        if not isinstance(f, B.web.FileField):
            raise FErr(400, "bad", f"send the file as multipart/form-data in field {field}")
        data = f.file.read(10 * 1024 * 1024 + 1)
        if not data or len(data) > 10 * 1024 * 1024:
            raise FErr(400, "bad", "file is empty or larger than 10 MB")
        fname, mime = str(f.filename or "file")[:120], str(f.content_type or "")
        if fname.rsplit(".", 1)[-1].lower() in F.bm.BAD_EXT:
            raise FErr(400, "bad", "this file type is not allowed")
        if fname.lower().startswith(("voice.", "circle.")):
            fname = "file_" + fname
        ms = str(to_int(d.get("duration")) * 1000)
        try:
            if name == "sendvoice":
                mime, fname, m["voice_dur"], m["voice_wave"] = F.bm.parse_voice({"voice_dur": ms, "voice_wave": "g" * 32}, data, mime) or (None,) * 4
                m["body"] = ""
            elif name == "sendvideonote":
                mime, fname, m["voice_dur"] = F.bm.parse_note({"note_dur": ms}, data, mime) or (None,) * 3
                m["body"] = ""
            else:
                mime = F.attach_info(fname, mime)[1]
        except F.bm.ApiError:
            mime = None
        if not mime:
            raise FErr(400, "bad", "bad format or duration (seconds)")
        m.update(file_data=data, file_mime=mime, file_name=fname, file_size=len(data))
    return m


async def _send(bot, name, d):
    chat = to_int(d.get("chat_id"))
    if name in ("forwardmessage", "copymessage"):
        r = await _source(bot, d)
        m = {k: r[k] for k in ("body", "file_data", "file_mime", "file_name", "file_size", "voice_dur", "voice_wave", "sticker_id")}
        m["fwd"] = r["sender_id"] if name == "forwardmessage" else None
    else:
        m = _payload(name, d)
        if name == "sendsticker":
            m["sticker_id"] = (await G._sticker_for_send(to_int(d.get("sticker_id"))))["id"]
    values = [m["body"], m["file_data"], m["file_mime"], m["file_name"], m["file_size"], m["voice_dur"], m["voice_wave"], m["fwd"]]
    reply = to_int(d.get("reply_to_message_id"))
    if chat < 0:
        c = await _own_group(bot, -chat)
        await A._post(bot, c, -chat)
        mid = await P().fetchval(
            "INSERT INTO forum_group_msgs(group_id,sender_id,body,file_data,file_mime,file_name,file_size,voice_dur,voice_wave,fwd_from,sticker_id,reply_to) "
            "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,(SELECT id FROM forum_group_msgs WHERE id=$12 AND group_id=$1)) RETURNING id",
            -chat, bot, *values, m["sticker_id"], reply)
    else:
        await _private_ok(bot, chat)
        if not F.bm.rate_ok(("botsend", bot, chat), 1):
            return _fail(429, "Too Many Requests")
        mid = await P().fetchval(
            "INSERT INTO direct_messages(sender_id,recipient_id,body,file_data,file_mime,file_name,file_size,voice_dur,voice_wave,fwd_from,reply_to) "
            "VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,(SELECT id FROM direct_messages WHERE id=$11 AND "
            "((sender_id=$1 AND recipient_id=$2) OR (sender_id=$2 AND recipient_id=$1)))) RETURNING id",
            bot, chat, *values, reply)
        if m["sticker_id"]:
            await P().execute("INSERT INTO forum_msg_stickers(msg_id,sticker_id) VALUES($1,$2) ON CONFLICT DO NOTHING", mid, m["sticker_id"])
        F.push_dm_all(bot, chat, None, m["body"], m["file_name"], m["file_mime"])
    res = {"message_id": mid, "chat": {"id": chat}}
    if "dice" in m:
        res["dice"] = {"emoji": "🎲", "value": m["dice"]}
    return _ok(res)


async def handle(bot, name, d):
    """Ответ Bot API или None, если метод обрабатывается дальше."""
    name, chat = name.lower(), to_int(d.get("chat_id"))
    if str(d.get("parse_mode") or "").lower() == "html":
        for k in ("text", "caption"):
            if isinstance(d.get(k), str):
                d[k] = html_to_md(d[k])
    try:
        if name in ("setmycommands", "deletemycommands"):
            menu = d.get("commands") if name == "setmycommands" else []
            menu = json.loads(menu) if isinstance(menu, str) else menu
            menu = [{"command": str(x["command"]).lstrip("/").lower()[:32], "description": str(x["description"])[:100]} for x in menu[:50]]
            await P().execute("UPDATE forum_bots SET menu=$2 WHERE bot_id=$1", bot, json.dumps(menu, ensure_ascii=False) if menu else "")
            return _ok()
        if name == "getmycommands":
            return _ok(json.loads(await P().fetchval("SELECT menu FROM forum_bots WHERE bot_id=$1", bot) or "[]"))
        if name in ("setmyname", "setmydescription"):
            col, key, size = ("first_name", "name", 64) if name == "setmyname" else ("bio", "description", 500)
            val = str(d.get(key) or "").strip()[:size]
            if not val and col == "first_name":
                return _fail(400, "Bad Request: name is empty")
            await P().execute(f"UPDATE users SET {col}=$2 WHERE user_id=$1", bot, val)
            return _ok()
        if name == "getwebhookinfo":
            return _ok({"url": await P().fetchval("SELECT webhook FROM forum_bots WHERE bot_id=$1", bot),
                        "pending_update_count": await P().fetchval("SELECT count(*) FROM forum_bot_updates WHERE bot_id=$1", bot)})
        if name == "sendchataction" and chat > 0:
            await _private_ok(bot, chat)
            F.bm._typing[(bot, chat, 0)] = time.monotonic()
            return _ok()
        if name == "editmessagecaption":                     # подпись — это обычный текст сообщения
            table, where, owner = ("forum_group_msgs", "group_id", -chat) if chat < 0 else ("direct_messages", "recipient_id", chat)
            r = await P().execute(f"UPDATE {table} SET body=$4,edited_at=now() WHERE id=$1 AND sender_id=$2 AND {where}=$3 AND file_data IS NOT NULL",
                                  to_int(d.get("message_id")), bot, owner, str(d.get("caption") or "")[:1000])
            return _ok() if str(r).endswith("1") else _fail(400, "Bad Request: message not found")
        if name in SEND and not (name == "sendsticker" and chat < 0):
            return await _send(bot, name, d)
    except FErr as e:
        return _fail(e.status, e.msg)
    except (ValueError, TypeError, KeyError, AttributeError):
        return _fail(400, "Bad Request")
    return None


# ---------------------------------------------------------------- события
async def _event(bot, user, key, body):
    await P().execute("INSERT INTO forum_bot_updates(bot_id,user_id,msg_id,text,kind) VALUES($1,$2,0,$3,'ev')",
                      bot, user, json.dumps({"key": key, "body": body}, ensure_ascii=False))


def _msg(mid, sender, chat, extra):
    return {"message_id": mid, "from": {"id": sender}, "chat": chat, "date": int(time.time()), **extra}


async def member_event(gid, actor, uid, joined):
    """Кто-то вошёл или вышел: узнают все боты чата, включая самого добавленного или удалённого."""
    bots = {r["bot_id"] for r in await P().fetch("SELECT b.bot_id FROM forum_group_members m JOIN forum_bots b ON b.bot_id=m.user_id WHERE m.group_id=$1", gid)}
    if await P().fetchval("SELECT 1 FROM forum_bots WHERE bot_id=$1", uid):
        bots.add(uid)
    extra = {"new_chat_members": [{"id": uid}]} if joined else {"left_chat_member": {"id": uid}}
    for bot in bots:
        await _event(bot, actor, "message", _msg(0, actor, {"id": -gid, "type": "group"}, extra))


async def edited_group(gid, sender, mid, text):
    if sender >= B.BASE_ID:
        return
    for r in await P().fetch("SELECT b.bot_id,m.role FROM forum_group_members m JOIN forum_bots b ON b.bot_id=m.user_id WHERE m.group_id=$1", gid):
        at = "@" + str(await B.N.get("user", r["bot_id"])).lower()
        if r["role"] == "admin" or at in text.lower().split():
            await _event(r["bot_id"], sender, "edited_message", _msg(mid, sender, {"id": -gid, "type": "group"}, {"text": text}))


async def edited_dm(user, bot, mid, text):
    if await P().fetchval("SELECT 1 FROM forum_bots WHERE bot_id=$1", bot):
        await _event(bot, user, "edited_message", _msg(mid, user, {"id": user}, {"text": text}))


async def poll_answer(user, mid, options):
    r = await P().fetchrow("SELECT m.sender_id FROM forum_group_msgs m JOIN forum_polls p ON p.msg_id=m.id JOIN forum_bots b ON b.bot_id=m.sender_id "
                           "WHERE m.id=$1 AND NOT p.anonymous", mid)
    if r:
        await _event(r["sender_id"], user, "poll_answer", {"poll_id": str(mid), "user": {"id": user}, "option_ids": options})


async def enrich(updates):
    """Добавляет имена и юзернеймы отправителей, тип чата и сообщение, на которое ответили."""
    try:
        people = []
        for u in updates:
            for body in (v for v in u.values() if isinstance(v, dict)):
                msg = body.get("message", body)
                people += [x for x in (body.get("from"), body.get("user"), body.get("left_chat_member")) if x] + body.get("new_chat_members", [])
                chat = msg.get("chat")
                if chat and chat["id"] > 0:
                    chat["type"] = "private"
        um = await F.users_map([p["id"] for p in people])
        for p in people:
            x = um.get(p["id"]) or {}
            p.update(first_name=x.get("name", ""), username=x.get("username", ""), is_bot=p["id"] >= B.BASE_ID)
        for u in updates:
            m = u.get("message")
            if not m or m["message_id"] <= 0:
                continue
            table = "forum_group_msgs" if m["chat"]["id"] < 0 else "direct_messages"
            r = await P().fetchrow(f"SELECT o.id,o.sender_id,o.body FROM {table} n JOIN {table} o ON o.id=n.reply_to WHERE n.id=$1", m["message_id"])
            if r:
                m["reply_to_message"] = {"message_id": r["id"], "from": {"id": r["sender_id"]}, "text": r["body"]}
    except Exception:
        logging.getLogger("forum").exception("bot update enrich failed")
    return updates
