# -*- coding: utf-8 -*-
"""Истории как в Telegram: фото или текст на 6–48 часов (по умолчанию 24).

Видят только те, с кем у автора есть личный чат (есть хотя бы одно сообщение в любую сторону) и нет блокировки.
Список приходит одним запросом GET /stories и рисуется вверху раздела «Чаты».
"""
import re
import secrets
import time

from aiohttp import web

import forum as F
import forum_groups as G
from forum import FErr, J, api, jbody, to_int, users_map

P = F.P
TTL_HOURS = (6, 12, 24, 48)
MAX_ACTIVE = 30
CAP_MAX, TEXT_MAX = 200, 400
VIDEO_MAX = 25 * 1024 * 1024


def video_mime(d):
    if d[4:8] == b"ftyp":
        return "video/quicktime" if d[8:12] == b"qt  " else "video/mp4"
    return "video/webm" if d[:4] == b"\x1aE\xdf\xa3" else None
BG_RE = re.compile(r"^#[0-9a-fA-F]{6}(,#[0-9a-fA-F]{6})?$")
IMG_OK = ("image/jpeg", "image/png", "image/webp", "image/gif")
_clean_at = 0.0

DDL = """
CREATE TABLE IF NOT EXISTS forum_stories(
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL, tok TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'photo', body TEXT NOT NULL DEFAULT '', bg TEXT NOT NULL DEFAULT '',
  data BYTEA, mime TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(), expires_at TIMESTAMPTZ NOT NULL);
CREATE INDEX IF NOT EXISTS forum_stories_user_idx ON forum_stories(user_id, expires_at);
CREATE TABLE IF NOT EXISTS forum_story_views(
  story_id BIGINT NOT NULL REFERENCES forum_stories(id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(story_id, user_id));
"""


async def cleanup():
    """Просроченные истории удаляем лениво, не чаще раза в минуту."""
    global _clean_at
    if time.monotonic() - _clean_at < 60:
        return
    _clean_at = time.monotonic()
    await P().execute("DELETE FROM forum_stories WHERE expires_at < now() - interval '1 hour'")


async def can_see(me, uid):
    """Видеть историю автора можно, если с ним есть личная переписка и нет блокировки."""
    if me == uid:
        return True
    rel = await P().fetchval(
        "SELECT 1 FROM direct_messages WHERE (sender_id=$1 AND recipient_id=$2) OR (sender_id=$2 AND recipient_id=$1) LIMIT 1", me, uid)
    if not rel:
        return False
    by_me, by_peer = await G.bm().block_state(me, uid)
    return not (by_me or by_peer)


def item(r, me, with_views=False):
    o = {"id": r["id"], "kind": r["kind"], "text": r["body"], "bg": r["bg"],
         "ts": r["created_at"].timestamp(), "exp": r["expires_at"].timestamp(),
         "seen": bool(r["seen"]) or r["user_id"] == me,
         "img": "/forum/api/stories/img/" + r["tok"] if r["kind"] in ("photo", "video") else ""}
    if with_views:
        o["views"] = r["views"]
    return o


@api
async def a_stories(request):
    """Свои истории + истории людей из моих чатов, сгруппированные по автору."""
    me = request["fuid"]
    await cleanup()
    rows = await P().fetch(
        """SELECT s.id,s.user_id,s.tok,s.kind,s.body,s.bg,s.created_at,s.expires_at,
             EXISTS(SELECT 1 FROM forum_story_views v WHERE v.story_id=s.id AND v.user_id=$1) seen,
             (SELECT count(*)::int FROM forum_story_views v WHERE v.story_id=s.id) views
           FROM forum_stories s
           WHERE s.expires_at>now() AND (s.user_id=$1 OR s.user_id IN (
               SELECT recipient_id FROM direct_messages WHERE sender_id=$1
               UNION SELECT sender_id FROM direct_messages WHERE recipient_id=$1))
           ORDER BY s.user_id, s.id""", me)
    mine, by_user = [], {}
    for r in rows:
        if r["user_id"] == me:
            mine.append(item(r, me, True))
        else:
            by_user.setdefault(r["user_id"], []).append(r)
    um = await users_map(list(by_user))
    users = []
    for uid, rs in by_user.items():
        if uid not in um:
            continue
        by_me, by_peer = await G.bm().block_state(me, uid)
        if by_me or by_peer:
            continue
        its = [item(r, me) for r in rs]
        users.append({"user": um[uid], "items": its, "unseen": sum(1 for x in its if not x["seen"]),
                      "last": max(x["ts"] for x in its)})
    users.sort(key=lambda g: (g["unseen"] == 0, -g["last"]))
    return J({"mine": mine, "users": users})


@api
async def a_story_create(request):
    me = request["fuid"]
    form = await request.clone(client_max_size=VIDEO_MAX + 1024 * 1024).post()
    if not G.bm().rate_ok(("fst", me), 3):
        raise FErr(429, "too_fast", "Не так быстро")
    hours = to_int(form.get("hours")) or 24
    if hours not in TTL_HOURS:
        hours = 24
    if await P().fetchval("SELECT count(*) FROM forum_stories WHERE user_id=$1 AND expires_at>now()", me) >= MAX_ACTIVE:
        raise FErr(400, "limit", "Не больше %d активных историй" % MAX_ACTIVE)
    text = str(form.get("text") or "").strip()
    f = form.get("file")
    if f is not None and hasattr(f, "file"):
        data = f.file.read()
        video = video_mime(data)
        mime = video or G._img_mime(data)
        if video:
            if len(data) > VIDEO_MAX:
                raise FErr(400, "bad_video", "Видео должно быть до 25 МБ")
        elif not data or len(data) > F.IMG_MAX or mime not in IMG_OK:
            raise FErr(400, "bad_image", "Нужна картинка до 4 МБ (JPEG, PNG, WebP, GIF)")
        kind, text, bg = "video" if video else "photo", text[:CAP_MAX], ""
    else:
        data = mime = None
        kind, text = "text", text[:TEXT_MAX]
        bg = str(form.get("bg") or "")
        if not text:
            raise FErr(400, "empty", "Напишите текст или выберите фото")
        if not BG_RE.match(bg):
            bg = "#6a46e0,#ff5c8a"
    if text:
        G.check_text(text)
    sid = await P().fetchval(
        """INSERT INTO forum_stories(user_id,tok,kind,body,bg,data,mime,expires_at)
           VALUES($1,$2,$3,$4,$5,$6,$7,now()+make_interval(hours=>$8)) RETURNING id""",
        me, secrets.token_urlsafe(16), kind, text, bg, data, mime, hours)
    return J({"ok": True, "id": sid})


async def a_story_img(request):
    """Как аватарки: <img> не передаёт токен, поэтому доступ по длинному случайному адресу."""
    r = await P().fetchrow("SELECT data,mime FROM forum_stories WHERE tok=$1 AND kind IN ('photo','video') AND expires_at>now()",
                           request.match_info.get("tok", ""))
    if not r or not r["data"]:
        raise web.HTTPNotFound()
    return web.Response(body=bytes(r["data"]), content_type=r["mime"],
                        headers={"Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff"})


@api
async def a_story_view(request):
    me = request["fuid"]
    d = await jbody(request)
    sid = to_int(d.get("id"))
    r = await P().fetchrow("SELECT user_id FROM forum_stories WHERE id=$1 AND expires_at>now()", sid)
    if not r:
        raise FErr(404, "not_found", "История недоступна")
    if r["user_id"] != me:
        if not await can_see(me, r["user_id"]):
            raise FErr(403, "forbidden", "История недоступна")
        import forum_prem
        if not (await forum_prem.flags_of(me))["story_anon"]:
            await P().execute("INSERT INTO forum_story_views(story_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING", sid, me)
    return J({"ok": True})


@api
async def a_story_viewers(request):
    me = request["fuid"]
    sid = to_int(request.query.get("id"))
    if await P().fetchval("SELECT user_id FROM forum_stories WHERE id=$1", sid) != me:
        raise FErr(403, "forbidden", "Просмотры видит только автор")
    rows = await P().fetch("SELECT user_id,at FROM forum_story_views WHERE story_id=$1 ORDER BY at DESC LIMIT 200", sid)
    um = await users_map([r["user_id"] for r in rows])
    return J({"items": [{"user": um[r["user_id"]], "ts": r["at"].timestamp()} for r in rows if r["user_id"] in um]})


@api
async def a_story_delete(request):
    me = request["fuid"]
    d = await jbody(request)
    await P().execute("DELETE FROM forum_stories WHERE id=$1 AND user_id=$2", to_int(d.get("id")), me)
    return J({"ok": True})


def install(r, A):
    r.add_get(A + "/stories", a_stories)
    r.add_post(A + "/stories", a_story_create)
    r.add_get(A + "/stories/img/{tok}", a_story_img)
    r.add_post(A + "/stories/view", a_story_view)
    r.add_get(A + "/stories/viewers", a_story_viewers)
    r.add_post(A + "/stories/delete", a_story_delete)
