"""Боты как в Telegram: команды с готовыми ответами без кода + Bot API (getMe, getUpdates, sendMessage) по токену."""
import asyncio
import hashlib
import hmac
import json
import secrets
import time
from urllib.parse import urlencode, urlsplit

from aiohttp import web

import forum as F
import forum_names as N
from forum import FErr, J, api, jbody, to_int

P = F.P
BASE_ID = 7_000_000_000_000_000      # id ботов: не пересекаются с Telegram и влезают в число JS
MAX_BOTS = 20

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
CREATE INDEX IF NOT EXISTS forum_bot_updates_idx ON forum_bot_updates(bot_id, id);
"""


async def _say(bot, user, text):
    mid = await P().fetchval("INSERT INTO direct_messages(sender_id,recipient_id,body) VALUES($1,$2,$3) RETURNING id", bot, user, text)
    F.push_dm_all(bot, user, None, text, None, None)
    return mid


async def on_message(user, peer, text, mid):
    """Сообщение пользователя боту. True — получатель бот."""
    if peer < BASE_ID:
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
                for t in ("forum_bot_updates", "forum_bot_chats", "forum_bots"):
                    await P().execute(f"DELETE FROM {t} WHERE bot_id=$1", bot)
                await N.drop("user", bot)
                await P().execute("UPDATE users SET first_name='Удалённый бот' WHERE user_id=$1", bot)
            elif d.get("revoke"):
                await P().execute("UPDATE forum_bots SET token=$2 WHERE bot_id=$1", bot, f"{bot}:{secrets.token_urlsafe(32)}")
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
    rows = await P().fetch("SELECT b.bot_id,b.token,b.commands,b.app_title,b.app_src,u.first_name,(SELECT count(*)::int FROM forum_bot_chats c WHERE c.bot_id=b.bot_id) users "
                           "FROM forum_bots b JOIN users u ON u.user_id=b.bot_id WHERE b.owner_id=$1 ORDER BY b.bot_id", me)
    names = await N.get_many("user", [r["bot_id"] for r in rows])
    return J({"bots": [{"id": r["bot_id"], "title": r["first_name"], "username": names.get(r["bot_id"], ""), "token": r["token"], "users": r["users"], "app_title": r["app_title"], "app_src": r["app_src"],
                        "commands": "\n".join(k + " " + v.replace("\n", "\\n") for k, v in json.loads(r["commands"]).items())} for r in rows]})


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

    bot = await P().fetchval("SELECT bot_id FROM forum_bots WHERE token=$1", request.match_info["token"])
    if not bot:
        return fail(401, "Unauthorized")
    d = dict(request.query)
    if request.method == "POST":
        try:
            d.update(await (request.json() if request.content_type == "application/json" else request.post()))
        except (ValueError, TypeError):
            return fail(400, "Bad Request")
    method = request.match_info["method"]
    if method == "getMe":
        return web.json_response({"ok": True, "result": {"id": bot, "is_bot": True, "username": await N.get("user", bot)}})
    if method == "getUpdates":
        offset, wait = to_int(d.get("offset")), max(0, min(to_int(d.get("timeout")), 25))
        if offset:
            await P().execute("DELETE FROM forum_bot_updates WHERE bot_id=$1 AND id<$2", bot, offset)
        for i in range(wait + 1):
            rows = await P().fetch("SELECT * FROM forum_bot_updates WHERE bot_id=$1 ORDER BY id LIMIT 100", bot)
            if rows or i == wait:
                break
            await asyncio.sleep(1)
        return web.json_response({"ok": True, "result": [
            {"update_id": r["id"], "message": {"message_id": r["msg_id"], "from": {"id": r["user_id"]}, "chat": {"id": r["user_id"]},
                                               "date": int(r["at"].timestamp()),
                                               **({"web_app_data": {"data": r["text"]}} if r["msg_id"] == -1 else {"text": r["text"]})}} for r in rows]})
    if method == "sendMessage":
        chat, text = to_int(d.get("chat_id")), str(d.get("text") or "").strip()[:4000]
        if not text:
            return fail(400, "message text is empty")
        # писать можно только тем, кто сам написал боту и не заблокировал его
        if not await P().fetchval("SELECT 1 FROM forum_bot_chats WHERE bot_id=$1 AND user_id=$2", bot, chat) or any(await F.bm.block_state(bot, chat)):
            return fail(403, "Forbidden: the user has not started the bot or blocked it")
        if not F.bm.rate_ok(("botsend", bot, chat), 1):
            return fail(429, "Too Many Requests")
        return web.json_response({"ok": True, "result": {"message_id": await _say(bot, chat, text), "chat": {"id": chat}, "text": text}})
    return fail(404, "Not Found")


def install(r, A):
    r.add_get(A + "/bots/app", a_app)
    r.add_post(A + "/bots/app", a_app)
    r.add_get(A + "/bots/sdk", a_sdk)
    r.add_get("/forum/webapp.js", a_sdk)
    r.add_get(A + "/bots", a_bots)
    r.add_post(A + "/bots", a_bots)
    r.add_route("*", "/forum/botapi/{token}/{method}", a_botapi)
