# -*- coding: utf-8 -*-
"""
BAZAR — NFT-подарки: коллекции коллекционных анимированных подарков.

Подключается из forum.py (DDL / install).

  • Каталог лежит в forum_gifts/catalog.json (коллекции → подарки, тираж supply), картинки — forum_gifts/<slug>.webp
    (статичный кадр) и <slug>.tgs (анимация). Чтобы добавить подарок: положите оба файла и допишите его в catalog.json — перезапуск сервера.
  • Каждый отправленный подарок — уникальный экземпляр: свой порядковый номер («№ 17 из 5 000») и случайный фон.
    Номера выдаются по счётчику (forum_gift_counter), поэтому не повторяются; когда тираж кончился — подарок больше не отправить.
  • Подарок стоит монет (цена по редкости, forum_coins.GIFT_PRICE); передача бесплатна. Получатель может скрыть его в профиле или передать дальше.

  GET  /forum/api/gifts/catalog            — коллекции, сколько выпущено, сколько действий осталось на сегодня
  GET  /forum/api/gifts/user?id=           — подарки пользователя (скрытые видит только он сам)
  GET  /forum/api/gifts/item?id=           — карточка одного экземпляра
  POST /forum/api/gifts/send               {to, slug, note?}
  POST /forum/api/gifts/transfer           {item_id, to}
  POST /forum/api/gifts/hide               {item_id, hidden}
  GET  /forum/api/gifts/img/{slug}         — картинка (публичная, кэшируется)
"""
from __future__ import annotations

import gzip
import json
import logging
import os
import random
import re

from aiohttp import web

import forum as F
import forum_coins as C
from forum import FErr, J, api, jbody, to_int

P = F.P
log = logging.getLogger("forum.gifts")

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "forum_gifts")
NOTE_MAX = 120

DDL = """
CREATE TABLE IF NOT EXISTS forum_gift_counter(slug TEXT PRIMARY KEY, n INT NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS forum_ny(uid BIGINT NOT NULL, year INT NOT NULL, slug TEXT NOT NULL, claimed BOOLEAN NOT NULL DEFAULT FALSE, PRIMARY KEY(uid,year));
CREATE TABLE IF NOT EXISTS forum_gift_free(slug TEXT NOT NULL, serial INT NOT NULL, PRIMARY KEY(slug,serial));
CREATE TABLE IF NOT EXISTS forum_gift_items(
    id SERIAL PRIMARY KEY, slug TEXT NOT NULL, serial INT NOT NULL, owner_id BIGINT NOT NULL, creator_id BIGINT NOT NULL,
    backdrop TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', hidden BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), received_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS forum_gift_items_serial_idx ON forum_gift_items(slug, serial);
CREATE INDEX IF NOT EXISTS forum_gift_items_owner_idx ON forum_gift_items(owner_id, received_at DESC);
ALTER TABLE forum_gift_items ADD COLUMN IF NOT EXISTS pin SMALLINT;
ALTER TABLE forum_gift_items ADD COLUMN IF NOT EXISTS pin_x REAL;
ALTER TABLE forum_gift_items ADD COLUMN IF NOT EXISTS pin_y REAL;
ALTER TABLE forum_gift_items ADD COLUMN IF NOT EXISTS symbol TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS forum_gift_items_pin_idx ON forum_gift_items(owner_id, pin) WHERE pin IS NOT NULL;
CREATE TABLE IF NOT EXISTS forum_gift_log(
    id SERIAL PRIMARY KEY, item_id INT NOT NULL, from_id BIGINT NOT NULL, to_id BIGINT NOT NULL, kind TEXT NOT NULL,
    at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS forum_gift_log_from_idx ON forum_gift_log(from_id, at DESC);
CREATE TABLE IF NOT EXISTS forum_msg_gifts(
    msg_id BIGINT PRIMARY KEY REFERENCES direct_messages(id) ON DELETE CASCADE, item_id INT NOT NULL, kind TEXT NOT NULL DEFAULT 'send');
"""

# фоны экземпляров: (код, название, цвет 1, цвет 2, вес выпадения)
BACKDROPS = [
    ("dusk", "Сумерки", "#3b2f6b", "#14102a", 30),
    ("mint", "Мята", "#2f7d6d", "#0f2b2a", 24),
    ("peach", "Персик", "#c9714f", "#4a2018", 20),
    ("ocean", "Океан", "#2d6fb0", "#0c2140", 14),
    ("rose", "Роза", "#b24a7a", "#3a1229", 8),
    ("cherry", "Вишня", "#b3263e", "#2e070f", 12), ("emerald", "Изумруд", "#1f9d6b", "#04291c", 12),
    ("lavender", "Лаванда", "#8f7ad6", "#2a2052", 12), ("sunset", "Закат", "#e8743b", "#4b1650", 9),
    ("ice", "Лёд", "#6cb8d8", "#123a52", 9), ("choco", "Шоколад", "#8a5a3c", "#241208", 9),
    ("coral", "Коралл", "#e26d6d", "#4d1822", 7), ("sapphire", "Сапфир", "#3552c9", "#080f3b", 6),
    ("lime", "Лайм", "#7fae2b", "#1d2c05", 5), ("amethyst", "Аметист", "#8b2fb8", "#21062f", 4),
    ("neon", "Неон", "#c21fa0", "#0a1650", 2), ("quark", "Кварк", "#9c9ab8", "#2d2d44", 2),
    ("gold", "Золото", "#c9a227", "#3d2e05", 3),
    ("void", "Пустота", "#2a2a2e", "#050507", 1),
]
BD = {b[0]: b for b in BACKDROPS}
BD_TOTAL = sum(b[4] for b in BACKDROPS)
# узоры: (код, название, вес); сами значки нарисованы в tools/gifts/showcase.js
SYMBOLS = [("heart", "Сердца", 16), ("star", "Звёзды", 16), ("snow", "Снежинки", 14), ("spark", "Искры", 12), ("flower", "Цветы", 10),
           ("paw", "Лапки", 9), ("moon", "Луны", 8), ("cross", "Кресты", 6), ("bolt", "Молнии", 4), ("gem", "Алмазы", 3),
           ("crown", "Короны", 1), ("quark", "Атомы", 1)]
SYM = {x[0]: x for x in SYMBOLS}

_CAT = {"collections": [], "items": {}}


def load_catalog():
    """Читает catalog.json; пропускает подарки без картинки."""
    with open(os.path.join(DIR, "catalog.json"), encoding="utf-8") as f:
        raw = json.load(f)
    cols, items = [], {}
    for c in raw.get("collections", []):
        its = []
        for it in c.get("items", []):
            slug = str(it.get("slug", ""))
            if not re.fullmatch(r"[a-z0-9-]{1,40}", slug) or not os.path.exists(os.path.join(DIR, slug + ".webp")) or slug in items:
                log.warning("gift %r пропущен (нет картинки или неверный slug)", slug)
                continue
            d = {"slug": slug, "title": str(it.get("title") or slug)[:60], "supply": max(1, to_int(it.get("supply"), 1000)),
                 "collection": c["id"], "collection_title": c.get("title", ""), "regular": bool(c.get("regular"))}
            d["rarity"] = rarity_of(d["supply"])
            d["price"] = max(1, to_int(it.get("price"), C.GIFT_PRICE[d["rarity"]]))      # свою цену можно задать в catalog.json
            its.append(d)
            items[slug] = d
        if its:
            cols.append({"id": c["id"], "title": c.get("title", c["id"]), "emoji": c.get("emoji", ""), "regular": bool(c.get("regular")), "items": its})
    _CAT["collections"], _CAT["items"] = cols, items
    return _CAT


def rarity_of(supply):
    return "legendary" if supply <= 1000 else "epic" if supply <= 5000 else "rare" if supply <= 10000 else "common"


def pick_backdrop(rng=random):
    return rng.choices([b[0] for b in BACKDROPS], weights=[b[4] for b in BACKDROPS])[0]


def pick_symbol(rng=random):
    return rng.choices([x[0] for x in SYMBOLS], weights=[x[2] for x in SYMBOLS])[0]


def _bd_json(code, symbol="", item_id=0):
    b = BD.get(code) or BD["dusk"]
    y = SYM.get(symbol) or SYMBOLS[item_id % len(SYMBOLS)]      # старым подаркам узор достаётся по номеру
    return {"code": b[0], "name": b[1], "c1": b[2], "c2": b[3], "pct": round(b[4] * 100 / BD_TOTAL, 1),
            "sym": y[0], "sym_name": y[1]}


def _item_json(r, um=None):
    g = _CAT["items"].get(r["slug"])
    if not g:
        return None
    out = {"id": r["id"], "slug": r["slug"], "title": g["title"], "collection": g["collection_title"], "rarity": g["rarity"],
           "serial": r["serial"], "supply": g["supply"], "regular": g["regular"],
           "backdrop": None if g["regular"] else _bd_json(r["backdrop"], r["symbol"], r["id"]), "note": r["note"], "hidden": r["hidden"], "pin": r["pin"],
           "ts": r["received_at"].timestamp()}
    if um is not None:
        out["owner"] = um.get(r["owner_id"])
        out["creator"] = um.get(r["creator_id"])
    return out


async def _check_target(me, to):
    if not to or to <= 0 or to == me or not await P().fetchval("SELECT 1 FROM users WHERE user_id=$1", to):
        raise FErr(400, "bad_user", "Выберите другого получателя")
    by_me, by_peer = await F.bm.block_state(me, to)
    if by_me or by_peer:
        raise FErr(403, "blocked", "Подарок недоступен (блокировка)")
    await F.need_allowed(me, to, "dms")


async def lock_counter(c, slug):
    """Блокирует счётчик подарка до конца транзакции и возвращает последний номер."""
    return await c.fetchval("INSERT INTO forum_gift_counter(slug,n) VALUES($1,0) ON CONFLICT(slug) DO UPDATE SET n=forum_gift_counter.n RETURNING n", slug)


async def mint(slug, creator, to, note, free=False):
    """Выпускает новый экземпляр: берёт следующий номер по счётчику; сверх тиража — ошибка."""
    g = _CAT["items"].get(slug)
    if not g:
        raise FErr(400, "bad_gift", "Такого подарка нет")
    async with P().acquire() as c:
        async with c.transaction():
            last = await lock_counter(c, slug)
            # сначала номера, освобождённые разработчиком (начиная с меньшего)
            n = await c.fetchval("DELETE FROM forum_gift_free WHERE slug=$1 AND serial=(SELECT min(serial) FROM forum_gift_free WHERE slug=$1) RETURNING serial", slug)
            if n is None:
                n = last + 1
                await c.execute("UPDATE forum_gift_counter SET n=$2 WHERE slug=$1", slug, n)
            if n > g["supply"] and not g["regular"]:       # у обычных подарков тиража нет
                raise FErr(409, "sold_out", "Тираж этого подарка закончился")
            if not free:
                await C.add(c, creator, -g["price"], "gift")     # в той же транзакции: не вышло — монеты на месте
            iid = await c.fetchval(
                "INSERT INTO forum_gift_items(slug,serial,owner_id,creator_id,backdrop,note,symbol) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id",
                slug, n, to, creator, pick_backdrop(), note, pick_symbol())
            await c.execute("INSERT INTO forum_gift_log(item_id,from_id,to_id,kind) VALUES($1,$2,$3,'send')", iid, creator, to)
    return iid


async def chat_card(frm, to, iid, kind="send"):
    """Подарок появляется в личном чате карточкой: красивый пузырь с картинкой, номером и подписью.
    Это обычное сообщение (видно в списке чатов и пушах), к которому привязан экземпляр подарка."""
    try:
        r = await P().fetchrow("SELECT slug FROM forum_gift_items WHERE id=$1", iid)
        g = _CAT["items"].get(r["slug"]) if r else None
        if not g:
            return
        body = ("🎁 Передан подарок · " if kind == "transfer" else "🎁 Подарок · ") + g["title"]
        mid = await P().fetchval("INSERT INTO direct_messages(sender_id,recipient_id,body) VALUES($1,$2,$3) RETURNING id", frm, to, body)
        await P().execute("INSERT INTO forum_msg_gifts(msg_id,item_id,kind) VALUES($1,$2,$3)", mid, iid, kind)
        F.push_dm_all(frm, to, None, body, None, None)
    except Exception:
        log.exception("gift chat card failed")


async def msg_gifts(msg_ids):
    """{id сообщения: карточка подарка} для списка сообщений чата."""
    if not msg_ids:
        return {}
    rows = await P().fetch(
        """SELECT g.msg_id, g.kind AS mkind, i.* FROM forum_msg_gifts g JOIN forum_gift_items i ON i.id=g.item_id WHERE g.msg_id=ANY($1::bigint[])""", list(msg_ids))
    out = {}
    for r in rows:
        j = _item_json(r)
        if j:
            j["kind"] = r["mkind"]
            j.pop("hidden", None)
            out[r["msg_id"]] = j
    return out


@api
async def a_catalog(request):
    me = request["fuid"]
    rows = await P().fetch("SELECT slug, n - (SELECT count(*) FROM forum_gift_free f WHERE f.slug=c.slug) AS n FROM forum_gift_counter c")
    made = {r["slug"]: r["n"] for r in rows}
    cols = []
    for c in _CAT["collections"]:
        cols.append({"id": c["id"], "title": c["title"], "emoji": c["emoji"], "regular": c["regular"],
                     "items": [{**i, "minted": min(made.get(i["slug"], 0), i["supply"])} for i in c["items"]]})
    return J({"collections": cols})


@api
async def a_user(request):
    me = request["fuid"]
    uid = to_int(request.query.get("id")) or me
    rows = await P().fetch(
        "SELECT * FROM forum_gift_items WHERE owner_id=$1" + ("" if uid == me else " AND NOT hidden") + " ORDER BY received_at DESC LIMIT 200", uid)
    um = await F.users_map([x for r in rows for x in (r["owner_id"], r["creator_id"])])
    items = [j for j in (_item_json(r, um) for r in rows) if j]
    return J({"items": items, "own": uid == me})


@api
async def a_item(request):
    me = request["fuid"]
    r = await P().fetchrow("SELECT * FROM forum_gift_items WHERE id=$1", to_int(request.query.get("id")))
    if not r or (r["hidden"] and r["owner_id"] != me):
        raise FErr(404, "not_found", "Подарок не найден")
    um = await F.users_map([r["owner_id"], r["creator_id"]])
    return J({"item": _item_json(r, um), "mine": r["owner_id"] == me})


@api
async def a_send(request):
    me = request["fuid"]
    d = await jbody(request)
    to = to_int(d.get("to"))
    slug = str(d.get("slug") or "")
    note = " ".join(str(d.get("note") or "").split())[:NOTE_MAX]
    if slug not in _CAT["items"]:
        raise FErr(400, "bad_gift", "Такого подарка нет")
    if to != me:                          # себе дарить можно — проверять некого
        await _check_target(me, to)
    await C.ensure(me)
    iid = await mint(slug, me, to, note)
    if to != me:
        await F.notify(to, "gift", me)
        await chat_card(me, to, iid, "send")
    r = await P().fetchrow("SELECT * FROM forum_gift_items WHERE id=$1", iid)
    return J({"item": _item_json(r)})


@api
async def a_transfer(request):
    me = request["fuid"]
    d = await jbody(request)
    iid, to = to_int(d.get("item_id")), to_int(d.get("to"))
    await _check_target(me, to)
    slug = await P().fetchval("SELECT slug FROM forum_gift_items WHERE id=$1 AND owner_id=$2", iid, me)
    if (_CAT["items"].get(slug) or {}).get("regular"):
        raise FErr(400, "regular", "Обычный подарок нельзя передать")
    async with P().acquire() as c:
        async with c.transaction():
            ok = await c.fetchval(
                "UPDATE forum_gift_items SET owner_id=$1,hidden=FALSE,pin=NULL,pin_x=NULL,pin_y=NULL,received_at=now() WHERE id=$2 AND owner_id=$3 RETURNING 1", to, iid, me)
            if not ok:
                raise FErr(404, "not_found", "Это не ваш подарок")
            await c.execute("INSERT INTO forum_gift_log(item_id,from_id,to_id,kind) VALUES($1,$2,$3,'transfer')", iid, me, to)
    await F.notify(to, "gift", me)
    await chat_card(me, to, iid, "transfer")
    return J({"ok": True})


@api
async def a_hide(request):
    me = request["fuid"]
    d = await jbody(request)
    ok = await P().fetchval("UPDATE forum_gift_items SET hidden=$1, pin=CASE WHEN $1 THEN NULL ELSE pin END, pin_x=CASE WHEN $1 THEN NULL ELSE pin_x END, pin_y=CASE WHEN $1 THEN NULL ELSE pin_y END WHERE id=$2 AND owner_id=$3 RETURNING 1",
                            bool(d.get("hidden")), to_int(d.get("item_id")), me)
    if not ok:
        raise FErr(404, "not_found", "Это не ваш подарок")
    return J({"ok": True})


async def a_img(request):
    slug = request.match_info.get("slug", "")
    if slug.endswith(".webp"):
        slug = slug[:-5]
    if slug not in _CAT["items"]:
        raise web.HTTPNotFound()
    return web.FileResponse(os.path.join(DIR, slug + ".webp"), headers={"Cache-Control": "public, max-age=604800, immutable"})


async def a_anim(request):
    """Анимация подарка: .tgs — это сжатый Lottie JSON."""
    slug = request.match_info.get("slug", "")
    path = os.path.join(DIR, slug + ".tgs")
    if slug not in _CAT["items"] or not os.path.exists(path):
        raise web.HTTPNotFound()
    with open(path, "rb") as f:
        data = gzip.decompress(f.read())
    return web.Response(body=data, content_type="application/json", headers={"Cache-Control": "public, max-age=604800"})


PINS = 10    # мест на обложке


@api
async def a_pin(request):
    me = request["fuid"]
    d = await jbody(request)
    iid, on = to_int(d.get("item_id")), bool(d.get("on"))
    async with P().acquire() as c:
        async with c.transaction():
            await c.execute("SELECT pg_advisory_xact_lock($1)", me)     # два нажатия разом не займут одно место
            r = await c.fetchrow("SELECT pin FROM forum_gift_items WHERE id=$1 AND owner_id=$2", iid, me)
            if not r:
                raise FErr(404, "not_found", "Это не ваш подарок")
            slot = r["pin"]
            if not on:
                slot = None
            elif slot is None:
                busy = {x["pin"] for x in await c.fetch("SELECT pin FROM forum_gift_items WHERE owner_id=$1 AND pin IS NOT NULL", me)}
                if len(busy) >= PINS:
                    raise FErr(409, "full", f"На обложке уже {PINS} подарков. Сначала уберите один")
                slot = next(i for i in range(PINS) if i not in busy)
            await c.execute("UPDATE forum_gift_items SET pin=$2, hidden=CASE WHEN $3 THEN FALSE ELSE hidden END, pin_x=CASE WHEN $3 THEN pin_x END, pin_y=CASE WHEN $3 THEN pin_y END WHERE id=$1", iid, slot, on)
    return J({"pin": slot})


def _frac(v):
    """Доля ширины/высоты обложки 0..1; всё остальное (в т.ч. NaN и True) — отказ."""
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= 1:
        raise FErr(400, "bad_pos", "Неверное место на обложке")
    return float(v)


@api
async def a_layout(request):
    """Где на обложке стоят выставленные подарки. x=y=null — вернуть на стандартное место."""
    me = request["fuid"]
    items = (await jbody(request)).get("items")
    if not isinstance(items, list) or len(items) > PINS:
        raise FErr(400, "bad_pos", "Неверное место на обложке")
    rows = []
    for it in items:
        if not isinstance(it, dict):
            raise FErr(400, "bad_pos", "Неверное место на обложке")
        reset = it.get("x") is None and it.get("y") is None
        rows.append((to_int(it.get("id")), me, None if reset else _frac(it.get("x")), None if reset else _frac(it.get("y"))))
    async with P().acquire() as c:
        async with c.transaction():
            for r in rows:      # чужие и не выставленные подарки просто не обновятся
                await c.execute("UPDATE forum_gift_items SET pin_x=$3,pin_y=$4 WHERE id=$1 AND owner_id=$2 AND pin IS NOT NULL", *r)
    return J({"ok": True})


@api
async def a_showcase(request):
    """Шапка профиля: выставленные подарки и баланс кварков (чужой — только если владелец открыл)."""
    me = request["fuid"]
    uid = to_int(request.query.get("id")) or me
    rows = await P().fetch("SELECT * FROM forum_gift_items WHERE owner_id=$1 AND pin IS NOT NULL AND NOT hidden ORDER BY pin LIMIT 10", uid)
    public = (await F.get_privacy(uid))["show_coins"]
    coins = None
    if uid == me or public:
        coins = await P().fetchval("SELECT balance FROM forum_wallet WHERE user_id=$1", uid) or 0
    return J({"endless": coins is not None and await C.is_endless(P(), uid), "pins": [{**j, "x": r["pin_x"], "y": r["pin_y"]} for r, j in ((r, _item_json(r)) for r in rows) if j], "coins": coins, "public": public})


def install(r, A):
    r.add_post(A + "/gifts/pin", a_pin)
    r.add_get(A + "/gifts/showcase", a_showcase)
    r.add_post(A + "/gifts/layout", a_layout)
    load_catalog()
    log.info("NFT-подарки: %d коллекций, %d подарков", len(_CAT["collections"]), len(_CAT["items"]))
    r.add_get(A + "/gifts/catalog", a_catalog)
    r.add_get(A + "/gifts/user", a_user)
    r.add_get(A + "/gifts/item", a_item)
    r.add_post(A + "/gifts/send", a_send)
    r.add_post(A + "/gifts/transfer", a_transfer)
    r.add_post(A + "/gifts/hide", a_hide)
    r.add_get(A + "/gifts/img/{slug}", a_img)
    r.add_get(A + "/gifts/anim/{slug}", a_anim)
