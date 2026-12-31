"""Новогодняя рулетка: 1 января 00:00–00:30 МСК, один зимний подарок на человека, бесплатно."""
import os, random
from datetime import datetime, timedelta, timezone
from aiohttp import web
import forum as F, forum_gifts as G
from forum import FErr, J, api

MSK = timezone(timedelta(hours=3))


def window(now=None):
    """(открыта ли, секунд до следующего старта, год)"""
    now = now or datetime.now(MSK)
    if now.month == 1 and now.day == 1 and now.hour == 0 and now.minute < 30:
        return True, 0, now.year
    return False, int((datetime(now.year + 1, 1, 1, tzinfo=MSK) - now).total_seconds()), now.year


def pool():
    return [g for c in G._CAT["collections"] if c.get("id", c.get("slug")) == "winter"
            for g in (G._CAT["items"].get(i["slug"]) for i in c["items"]) if g]


def roll():
    p = pool()          # чем меньше тираж, тем реже
    return random.choices(p, weights=[g["supply"] or 1000 for g in p])[0]["slug"]


async def is_test(request):
    return request.query.get("test") == "1" and await F._is_dev(request["fuid"])


@api
async def a_state(request):
    op, wait, year = window()
    test = await is_test(request)
    row = None if test else await F.P().fetchrow(
        "SELECT slug,claimed FROM forum_ny WHERE uid=$1 AND year=$2", request["fuid"], year)
    return J({"open": op or test, "wait": wait, "year": year, "prize": row and row["slug"],
              "claimed": bool(row and row["claimed"]),
              "items": [{"slug": g["slug"], "title": g["title"]} for g in pool()]})


@api
async def a_spin(request):
    if await is_test(request):
        return J({"slug": roll()})
    op, _, year = window()
    if not op:
        raise FErr(403, "closed", "Рулетка открыта 1 января с 00:00 до 00:30 по Москве")
    uid = request["fuid"]
    await F.P().execute("INSERT INTO forum_ny(uid,year,slug) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", uid, year, roll())
    return J({"slug": await F.P().fetchval("SELECT slug FROM forum_ny WHERE uid=$1 AND year=$2", uid, year)})


@api
async def a_claim(request):
    uid, year = request["fuid"], window()[2]
    slug = await F.P().fetchval(       # атомарно: двойное нажатие не выдаст два подарка
        "UPDATE forum_ny SET claimed=TRUE WHERE uid=$1 AND year=$2 AND NOT claimed RETURNING slug", uid, year)
    if not slug:
        raise FErr(409, "claimed", "Подарок уже забран")
    try:
        await G.mint(slug, uid, uid, "С Новым годом! 🎄", free=True)
    except BaseException:
        await F.P().execute("UPDATE forum_ny SET claimed=FALSE WHERE uid=$1 AND year=$2", uid, year)
        raise
    return J({"ok": True})


VIDEO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "forum_assets", "ny.mp4")


async def a_video(request):     # публичный, как картинки подарков: <video> не шлёт токен
    return web.FileResponse(VIDEO, headers={"Cache-Control": "public, max-age=86400"})


def install(r, A):
    r.add_get(A + "/ny/video", a_video)
    r.add_get(A + "/ny/state", a_state)
    r.add_post(A + "/ny/spin", a_spin)
    r.add_post(A + "/ny/claim", a_claim)
