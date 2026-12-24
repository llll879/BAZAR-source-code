# -*- coding: utf-8 -*-
"""
BAZAR — «Моя пара»: общее пространство. Виджеты, «Скучаю», записка и рисунок, вопрос дня,
игра «камень, ножницы, бумага», общий питомец, списки желаний и даты.

  GET  /forum/api/couple/space    — всё состояние пространства
  POST /forum/api/couple/widget   {mood?, note?, doodle?, battery?, charging?, tz?}
  POST /forum/api/couple/miss     {}
  POST /forum/api/couple/item     {op: add|toggle|del, kind?, title?, day?, id?}
  POST /forum/api/couple/play     {kind: answer|rps|feed|play, value?}
  POST /forum/api/couple/pet      {name}
"""
from __future__ import annotations

import base64
import datetime as dt

import forum as F
import forum_couple as CP
from forum import FErr, J, api, jbody, to_int

P = F.P

MOODS = ("sun", "cloud", "rain", "storm", "moon", "fire", "heart")
RPS = ("rock", "scissors", "paper")
NOTE_MAX, TITLE_MAX, ANSWER_MAX, NAME_MAX = 120, 80, 200, 20
DOODLE_MAX = 120_000          # символов data-URI
ITEMS_MAX = 60
XP_ANSWERS = 15               # оба ответили на вопрос дня
XP_PET = 2                    # забота о питомце

QUESTIONS = [
    "Какой момент с партнёром вы вспоминаете чаще всего?",
    "Куда бы вы поехали вдвоём прямо сейчас?",
    "Что партнёр делает такого, от чего вам тепло?",
    "Какая песня напоминает вам о вас двоих?",
    "Что вы хотите попробовать вместе в этом месяце?",
    "Какое у партнёра самое милое увлечение?",
    "Идеальный вечер вдвоём — это какой?",
    "Что вы подумали при первой встрече?",
    "За что вы хотите сказать партнёру спасибо?",
    "Какое блюдо вы бы приготовили вместе?",
    "Где вы видите вас двоих через год?",
    "Что всегда поднимает вам настроение?",
    "Какой фильм стоит посмотреть вдвоём?",
    "Чему вы научились друг у друга?",
]

DDL = """
CREATE TABLE IF NOT EXISTS forum_couple_widget(
    couple_id INT NOT NULL REFERENCES forum_couples(id) ON DELETE CASCADE, user_id BIGINT NOT NULL,
    mood TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', doodle TEXT NOT NULL DEFAULT '',
    battery INT, charging BOOLEAN NOT NULL DEFAULT FALSE, tz_off INT, PRIMARY KEY(couple_id, user_id));
CREATE TABLE IF NOT EXISTS forum_couple_item(
    id SERIAL PRIMARY KEY, couple_id INT NOT NULL REFERENCES forum_couples(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, title TEXT NOT NULL, day DATE, done BOOLEAN NOT NULL DEFAULT FALSE);
CREATE TABLE IF NOT EXISTS forum_couple_daily(
    couple_id INT NOT NULL REFERENCES forum_couples(id) ON DELETE CASCADE, user_id BIGINT NOT NULL,
    day DATE NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL DEFAULT '', PRIMARY KEY(couple_id, user_id, day, kind));
CREATE TABLE IF NOT EXISTS forum_couple_pet(
    couple_id INT PRIMARY KEY REFERENCES forum_couples(id) ON DELETE CASCADE, name TEXT NOT NULL);
"""


def clean(s, n):
    return " ".join(str(s or "").split())[:n]


def clean_doodle(s):
    s = str(s or "")
    if not s:
        return ""
    head = "data:image/png;base64,"
    if len(s) > DOODLE_MAX or not s.startswith(head):
        raise FErr(400, "bad_doodle", "Рисунок слишком большой или повреждён")
    try:
        raw = base64.b64decode(s[len(head):], validate=True)
    except ValueError:
        raise FErr(400, "bad_doodle", "Рисунок повреждён")
    if not raw.startswith(b"\x89PNG\r\n\x1a\n"):
        raise FErr(400, "bad_doodle", "Нужен PNG")
    return s


async def _active(uid):
    c = await CP._mine(uid)
    if not c or c["status"] != "active":
        raise FErr(404, "not_found", "Пары пока нет")
    return c


async def _state(uid, c=None):
    c = c or await _active(uid)
    cid, pid = c["id"], CP._partner(c, uid)
    today = await CP._today()
    w = {r["user_id"]: r for r in await P().fetch("SELECT * FROM forum_couple_widget WHERE couple_id=$1", cid)}

    def widget(u):
        r = w.get(u)
        if not r:
            return {"mood": "", "note": "", "doodle": "", "battery": None, "charging": False, "tz": None}
        return {"mood": r["mood"], "note": r["note"], "doodle": r["doodle"], "battery": r["battery"],
                "charging": r["charging"], "tz": r["tz_off"]}

    rows = await P().fetch("SELECT user_id,kind,value FROM forum_couple_daily WHERE couple_id=$1 AND day=$2", cid, today)
    d = {(r["user_id"], r["kind"]): r["value"] for r in rows}
    miss = lambda u: to_int(d.get((u, "miss")))
    my_a, their_a = d.get((uid, "answer")), d.get((pid, "answer"))
    my_r, their_r = d.get((uid, "rps")), d.get((pid, "rps"))
    care = await P().fetchval("SELECT count(*) FROM forum_couple_daily WHERE couple_id=$1 AND kind IN ('feed','play')", cid)
    name = await P().fetchval("SELECT name FROM forum_couple_pet WHERE couple_id=$1", cid)
    items = await P().fetch("SELECT id,kind,title,day,done FROM forum_couple_item WHERE couple_id=$1 ORDER BY done,day,id", cid)
    um = await F.users_map([pid])
    head = {"name": (um.get(pid) or F.ghost(pid)).get("name", ""),
            "days": max(0, (today - c["since"]).days) + 1 if c["since"] else 1}
    return {
        "head": head, "me": widget(uid), "partner": widget(pid),
        "miss": {"me": miss(uid), "partner": miss(pid)},
        # ответ и ход партнёра не отдаём, пока не сделан свой
        "question": {"text": QUESTIONS[today.toordinal() % len(QUESTIONS)], "me": my_a,
                     "partner": their_a if my_a else None, "partner_done": their_a is not None},
        "rps": {"me": my_r, "partner": their_r if my_r else None, "partner_done": their_r is not None},
        "pet": {"name": name or "Комочек", "care": care, "size": min(5, 1 + care // 10),
                "fed": (uid, "feed") in d, "played": (uid, "play") in d,
                "partner_fed": (pid, "feed") in d, "partner_played": (pid, "play") in d},
        "items": [{"id": r["id"], "kind": r["kind"], "title": r["title"], "done": r["done"],
                   "day": r["day"].isoformat() if r["day"] else None,
                   "left": (r["day"] - today).days if r["day"] else None} for r in items],
    }


@api
async def a_space(request):
    return J(await _state(request["fuid"]))


@api
async def a_widget(request):
    me = request["fuid"]
    d = await jbody(request)
    c = await _active(me)
    vals = {}
    if "mood" in d:
        if d["mood"] not in MOODS and d["mood"] != "":
            raise FErr(400, "bad_mood", "Такого настроения нет")
        vals["mood"] = d["mood"]
    if "note" in d:
        vals["note"] = clean(d["note"], NOTE_MAX)
    if "doodle" in d:
        vals["doodle"] = clean_doodle(d["doodle"])
    if "battery" in d:
        vals["battery"] = max(0, min(100, to_int(d["battery"])))
        vals["charging"] = bool(d.get("charging"))
    if "tz" in d:
        vals["tz_off"] = max(-720, min(840, to_int(d["tz"])))
    if vals:
        cols = list(vals)                       # имена колонок — только из кода выше
        marks = ",".join(f"${i + 3}" for i in range(len(cols)))
        upd = ",".join(f"{k}=EXCLUDED.{k}" for k in cols)
        await P().execute(
            f"INSERT INTO forum_couple_widget(couple_id,user_id,{','.join(cols)}) VALUES($1,$2,{marks}) "
            f"ON CONFLICT (couple_id,user_id) DO UPDATE SET {upd}", c["id"], me, *vals.values())
    return J(await _state(me, c))


@api
async def a_miss(request):
    me = request["fuid"]
    c = await _active(me)
    if not F.bm.rate_ok(("couple_miss", me), 1):
        raise FErr(429, "too_fast", "Не так быстро")
    today = await CP._today()
    await P().execute(
        "INSERT INTO forum_couple_daily(couple_id,user_id,day,kind,value) VALUES($1,$2,$3,'miss','1') "
        "ON CONFLICT (couple_id,user_id,day,kind) DO UPDATE SET value=(forum_couple_daily.value::int+1)::text",
        c["id"], me, today)
    if F.bm.rate_ok(("couple_miss_note", me), 600):      # уведомление — не чаще раза в 10 минут
        await F.notify(CP._partner(c, me), "couple_miss", me)
    return J(await _state(me, c))


@api
async def a_item(request):
    me = request["fuid"]
    d = await jbody(request)
    c = await _active(me)
    op, iid = d.get("op"), to_int(d.get("id"))
    if op == "add":
        kind = "date" if d.get("kind") == "date" else "wish"
        title = clean(d.get("title"), TITLE_MAX)
        if not title:
            raise FErr(400, "empty", "Напишите название")
        day = None
        if kind == "date":
            try:
                day = dt.date.fromisoformat(str(d.get("day") or "")[:10])
            except ValueError:
                raise FErr(400, "bad_date", "Выберите дату")
        if await P().fetchval("SELECT count(*) FROM forum_couple_item WHERE couple_id=$1", c["id"]) >= ITEMS_MAX:
            raise FErr(409, "full", "Список заполнен — удалите что-нибудь")
        await P().execute("INSERT INTO forum_couple_item(couple_id,kind,title,day) VALUES($1,$2,$3,$4)", c["id"], kind, title, day)
    elif op == "toggle":
        await P().execute("UPDATE forum_couple_item SET done=NOT done WHERE id=$1 AND couple_id=$2", iid, c["id"])
    elif op == "del":
        await P().execute("DELETE FROM forum_couple_item WHERE id=$1 AND couple_id=$2", iid, c["id"])
    else:
        raise FErr(400, "bad_op", "Неизвестное действие")
    return J(await _state(me, c))


@api
async def a_play(request):
    me = request["fuid"]
    d = await jbody(request)
    c = await _active(me)
    kind = d.get("kind")
    if kind == "answer":
        value = clean(d.get("value"), ANSWER_MAX)
        if not value:
            raise FErr(400, "empty", "Напишите ответ")
    elif kind == "rps":
        value = d.get("value")
        if value not in RPS:
            raise FErr(400, "bad_move", "Такого хода нет")
    elif kind in ("feed", "play"):
        value = ""
    else:
        raise FErr(400, "bad_kind", "Неизвестное действие")
    today = await CP._today()
    async with P().acquire() as con:
        async with con.transaction():
            # блокировка строки пары: бонус за два ответа начисляется ровно один раз
            await con.fetchval("SELECT id FROM forum_couples WHERE id=$1 FOR UPDATE", c["id"])
            ok = await con.fetchval(
                "INSERT INTO forum_couple_daily(couple_id,user_id,day,kind,value) VALUES($1,$2,$3,$4,$5) "
                "ON CONFLICT DO NOTHING RETURNING 1", c["id"], me, today, kind, value)
            if not ok:
                raise FErr(409, "done", "Сегодня это уже сделано")
            gain = XP_PET if kind in ("feed", "play") else 0
            if kind == "answer" and await con.fetchval(
                    "SELECT count(*) FROM forum_couple_daily WHERE couple_id=$1 AND day=$2 AND kind='answer'", c["id"], today) == 2:
                gain = XP_ANSWERS
            if gain:
                await con.execute("UPDATE forum_couples SET xp=xp+$2 WHERE id=$1", c["id"], gain)
    out = await _state(me)
    out["gain"] = gain
    return J(out)


@api
async def a_pet(request):
    me = request["fuid"]
    d = await jbody(request)
    c = await _active(me)
    name = clean(d.get("name"), NAME_MAX)
    if not name:
        raise FErr(400, "empty", "Введите имя")
    await P().execute("INSERT INTO forum_couple_pet(couple_id,name) VALUES($1,$2) "
                      "ON CONFLICT (couple_id) DO UPDATE SET name=EXCLUDED.name", c["id"], name)
    return J(await _state(me, c))


def install(r, A):
    r.add_get(A + "/couple/space", a_space)
    for path, fn in (("widget", a_widget), ("miss", a_miss), ("item", a_item), ("play", a_play), ("pet", a_pet)):
        r.add_post(A + "/couple/" + path, fn)
