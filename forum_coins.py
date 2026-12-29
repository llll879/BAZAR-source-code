# -*- coding: utf-8 -*-
"""
Кварки (монеты BAZAR) и приглашения.

  • Получить: +50 за первый вход в кошелёк, ежедневный бонус 5…11 (растёт с серией), приглашения.
  • Приглашение: друг регистрируется по ссылке /forum?ref=КОД (или вводит код в кошельке в первые 3 дня).
    Награда приходит, когда он «живой»: аккаунту не меньше суток и отправлено от 5 сообщений. Тогда пригласившему +100,
    другу +50, за каждых 5 друзей ещё +250. Не больше 10 наград за сутки (защита от накрутки).
  • Потратить: Premium (PLANS) и подарки (цена по редкости, GIFT_PRICE).

  GET  /forum/api/coins            POST /forum/api/coins/daily
  POST /forum/api/coins/code {code}    POST /forum/api/coins/premium {plan}
  POST /forum/api/coins/dev {user_id, delta}  — только разработчик
"""
import datetime as dt
import secrets

import forum as F
from forum import FErr, J, api, jbody, to_int

P = F.P
WELCOME, REF_INVITER, REF_FRIEND, MILESTONE, MILESTONE_EVERY = 50, 100, 50, 250, 5
REF_PER_DAY, MIN_MESSAGES, CODE_DAYS = 10, 5, 3
PLANS = {"m1": (30, 500), "m3": (90, 1300), "y1": (365, 4500)}
GIFT_PRICE = {"common": 25, "rare": 50, "epic": 100, "legendary": 300}

DDL = """
CREATE TABLE IF NOT EXISTS forum_wallet(
    user_id BIGINT PRIMARY KEY, balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0), code TEXT NOT NULL UNIQUE,
    inviter BIGINT, rewarded BOOLEAN NOT NULL DEFAULT FALSE, rewarded_at TIMESTAMPTZ, streak INT NOT NULL DEFAULT 0, daily_on DATE);
ALTER TABLE forum_wallet ADD COLUMN IF NOT EXISTS endless BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS forum_wallet_inviter_idx ON forum_wallet(inviter);
CREATE TABLE IF NOT EXISTS forum_coin_log(
    id SERIAL PRIMARY KEY, user_id BIGINT NOT NULL, delta BIGINT NOT NULL, kind TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS forum_coin_log_user_idx ON forum_coin_log(user_id, id DESC);
"""


async def is_endless(c, uid):
    """Бесконечные кварки: действуют, только пока человек остаётся разработчиком."""
    return bool(await c.fetchval("SELECT endless FROM forum_wallet WHERE user_id=$1", uid)) and await F._is_dev(uid)


async def add(c, uid, delta, kind):
    """Меняет баланс внутри транзакции. Уйти в минус нельзя."""
    if delta < 0 and await is_endless(c, uid):      # с бесконечного счёта ничего не списывается
        return await c.fetchval("SELECT balance FROM forum_wallet WHERE user_id=$1", uid)
    ok = await c.fetchval("UPDATE forum_wallet SET balance=balance+$2 WHERE user_id=$1 AND balance+$2>=0 RETURNING balance", uid, delta)
    if ok is None:
        raise FErr(402, "no_coins", "Не хватает кварков")
    await c.execute("INSERT INTO forum_coin_log(user_id,delta,kind) VALUES($1,$2,$3)", uid, delta, kind)
    return ok


async def ensure(uid):
    async with P().acquire() as c:
        async with c.transaction():
            new = await c.fetchval("INSERT INTO forum_wallet(user_id,code) VALUES($1,$2) ON CONFLICT(user_id) DO NOTHING RETURNING 1",
                                   uid, secrets.token_hex(4))
            if new:
                await add(c, uid, WELCOME, "welcome")


async def settle(uid):
    """Выдаёт награды по приглашениям, где друг уже выполнил условие (сам пользователь и приглашённые им)."""
    rows = await P().fetch(
        """SELECT w.user_id, w.inviter FROM forum_wallet w JOIN forum_accounts a ON a.user_id=w.user_id
           WHERE (w.user_id=$1 OR w.inviter=$1) AND w.inviter IS NOT NULL AND NOT w.rewarded AND a.created_at < now() - interval '1 day'
             AND (SELECT count(*) FROM (SELECT 1 FROM direct_messages WHERE sender_id=w.user_id
                    UNION ALL SELECT 1 FROM forum_group_msgs WHERE sender_id=w.user_id LIMIT $2) m) >= $2 LIMIT 20""", uid, MIN_MESSAGES)
    for r in rows:
        friend, boss = r["user_id"], r["inviter"]
        await ensure(boss)
        async with P().acquire() as c:
            async with c.transaction():
                await c.execute("SELECT 1 FROM forum_wallet WHERE user_id=$1 FOR UPDATE", boss)   # награды одному человеку — по очереди
                if await c.fetchval("SELECT count(*) FROM forum_wallet WHERE inviter=$1 AND rewarded_at > now() - interval '1 day'", boss) >= REF_PER_DAY:
                    continue
                if not await c.fetchval("UPDATE forum_wallet SET rewarded=TRUE, rewarded_at=now() WHERE user_id=$1 AND NOT rewarded RETURNING 1", friend):
                    continue
                await add(c, boss, REF_INVITER, "ref")
                await add(c, friend, REF_FRIEND, "invited")
                if await c.fetchval("SELECT count(*) FROM forum_wallet WHERE inviter=$1 AND rewarded", boss) % MILESTONE_EVERY == 0:
                    await add(c, boss, MILESTONE, "milestone")


async def _can_enter(uid, w):
    if w["inviter"]:
        return False
    return bool(await P().fetchval("SELECT 1 FROM forum_accounts WHERE user_id=$1 AND created_at > now() - make_interval(days => $2)", uid, CODE_DAYS))


def _today():
    return dt.datetime.now(dt.timezone.utc).date()


@api
async def a_wallet(request):
    me = request["fuid"]
    await ensure(me)
    await settle(me)
    w = await P().fetchrow("SELECT * FROM forum_wallet WHERE user_id=$1", me)
    n = await P().fetchrow("SELECT count(*) total, count(*) FILTER (WHERE rewarded) done FROM forum_wallet WHERE inviter=$1", me)
    log = await P().fetch("SELECT delta,kind,at FROM forum_coin_log WHERE user_id=$1 ORDER BY id DESC LIMIT 20", me)
    return J({"dev": await F._is_dev(me), "endless": await is_endless(P(), me), "balance": w["balance"], "code": w["code"], "link": f"{F._base()}/forum?ref={w['code']}",
              "invited": n["total"], "rewarded": n["done"], "daily": w["daily_on"] != _today(),
              "streak": w["streak"] if w["daily_on"] and (_today() - w["daily_on"]).days <= 1 else 0, "can_code": await _can_enter(me, w),
              "plans": [{"id": k, "days": d, "price": p} for k, (d, p) in PLANS.items()],
              "log": [{"delta": r["delta"], "kind": r["kind"], "ts": r["at"].timestamp()} for r in log]})


@api
async def a_daily(request):
    me, today = request["fuid"], _today()
    await ensure(me)
    async with P().acquire() as c:
        async with c.transaction():
            w = await c.fetchrow("SELECT streak,daily_on FROM forum_wallet WHERE user_id=$1 FOR UPDATE", me)
            if w["daily_on"] == today:
                raise FErr(409, "taken", "Сегодня уже получено")
            streak = w["streak"] + 1 if w["daily_on"] == today - dt.timedelta(days=1) else 1
            got = 4 + min(streak, 7)
            await c.execute("UPDATE forum_wallet SET streak=$2, daily_on=$3 WHERE user_id=$1", me, streak, today)
            await add(c, me, got, "daily")
    return J({"got": got, "streak": streak})


@api
async def a_code(request):
    me = request["fuid"]
    code = str((await jbody(request)).get("code") or "").strip().lower()[:16]
    await ensure(me)
    w = await P().fetchrow("SELECT * FROM forum_wallet WHERE user_id=$1", me)
    if not await _can_enter(me, w):
        raise FErr(403, "late", "Код можно ввести один раз, в первые 3 дня после регистрации")
    boss = await P().fetchrow("SELECT user_id,inviter FROM forum_wallet WHERE code=$1", code)
    if not boss or boss["user_id"] == me or boss["inviter"] == me:
        raise FErr(400, "bad_code", "Такой код не подходит")
    await P().execute("UPDATE forum_wallet SET inviter=$2 WHERE user_id=$1 AND inviter IS NULL", me, boss["user_id"])
    return J({"ok": True})


@api
async def a_buy_premium(request):
    me = request["fuid"]
    plan = PLANS.get(str((await jbody(request)).get("plan")))
    if not plan:
        raise FErr(400, "bad_plan", "Нет такого тарифа")
    days, price = plan
    await ensure(me)
    async with P().acquire() as c:
        async with c.transaction():                    # списание и Premium — вместе или никак
            left = await add(c, me, -price, "premium")
            await c.execute("INSERT INTO forum_premium(user_id,until,granted_by,note) VALUES($1, now() + make_interval(days => $2), $1, 'за кварки') "
                            "ON CONFLICT(user_id) DO UPDATE SET until = GREATEST(forum_premium.until, now()) + make_interval(days => $2)", me, days)
    return J({"ok": True, "balance": left})


@api
async def a_dev_coins(request):
    me = request["fuid"]
    if not await F._is_dev(me):
        raise FErr(403, "forbidden", "Только для разработчика")
    body = await jbody(request)
    if "endless" in body:                                   # только себе
        await ensure(me)
        await P().execute("UPDATE forum_wallet SET endless=$2 WHERE user_id=$1", me, bool(body["endless"]))
        return J({"ok": True})
    uid = to_int(body.get("user_id")) or me
    delta = to_int(body.get("delta"))
    if not delta or abs(delta) > 1_000_000_000:
        raise FErr(400, "bad_sum", "От 1 до 1 000 000 000")
    if not await P().fetchval("SELECT 1 FROM forum_accounts WHERE user_id=$1", uid):
        raise FErr(404, "not_found", "Нет такого пользователя")
    await ensure(uid)
    async with P().acquire() as c:
        async with c.transaction():
            left = await add(c, uid, delta, "dev")
    return J({"ok": True, "balance": left})


def install(r, A):
    r.add_post(A + "/coins/dev", a_dev_coins)
    r.add_get(A + "/coins", a_wallet)
    r.add_post(A + "/coins/daily", a_daily)
    r.add_post(A + "/coins/code", a_code)
    r.add_post(A + "/coins/premium", a_buy_premium)
