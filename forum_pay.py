"""Переводы и счета кварков, каталог ботов."""
import forum as F
import forum_coins as C
import forum_names as N
from forum import FErr, J, api, jbody, to_int

P = F.P
DDL = """
CREATE TABLE IF NOT EXISTS forum_invoices(
    id SERIAL PRIMARY KEY, seller BIGINT NOT NULL, payer BIGINT NOT NULL, amount BIGINT NOT NULL CHECK (amount > 0),
    note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'open', at TIMESTAMPTZ NOT NULL DEFAULT now());
ALTER TABLE forum_bots ADD COLUMN IF NOT EXISTS catalog BOOLEAN NOT NULL DEFAULT FALSE;
"""


def _sum(v):
    n = to_int(v)
    if not 0 < n <= 1_000_000:
        raise FErr(400, "bad_sum", "Сумма от 1 до 1 000 000")
    return n


async def _person(me, name):
    found = await N.resolve(str(name or "").strip().lstrip("@"))
    uid = found and found["kind"] == "user" and found["id"]
    from forum_bots import is_bot
    if not uid or uid == me or is_bot(uid) or any(await F.bm.block_state(me, uid)):
        raise FErr(404, "not_found", "Этому пользователю нельзя отправить")
    return uid


async def _move(c, a, b, n):
    """Та же защита от накрутки, что и у приглашений: сутки и 5 сообщений."""
    if not await c.fetchval(
            "SELECT 1 FROM forum_accounts a WHERE user_id=$1 AND created_at < now() - interval '1 day' AND (SELECT count(*) FROM "
            "(SELECT 1 FROM direct_messages WHERE sender_id=$1 UNION ALL SELECT 1 FROM forum_group_msgs WHERE sender_id=$1 LIMIT 5) m) >= 5", a):
        if not await F._is_dev(a):
            raise FErr(403, "too_new", "Переводы открываются через сутки после регистрации и 5 сообщений")
    await c.fetch("SELECT 1 FROM forum_wallet WHERE user_id = ANY($1::bigint[]) ORDER BY user_id FOR UPDATE", [a, b])  # без взаимных блокировок
    await C.add(c, a, -n, "transfer_out")
    await C.add(c, b, n, "transfer_in")


@api
async def a_pay(request):
    me = request["fuid"]
    await C.ensure(me)
    if request.method == "POST":
        d = await jbody(request)
        act = d.get("act")
        if not F.bm.rate_ok(("pay", me), 2):
            raise FErr(429, "too_fast", "Не так быстро")
        if act in ("send", "bill"):
            other, n = await _person(me, d.get("to")), _sum(d.get("amount"))
            await C.ensure(other)
        async with P().acquire() as c:
            async with c.transaction():
                if act == "send":
                    await _move(c, me, other, n)
                elif act == "bill":
                    if await c.fetchval("SELECT count(*) FROM forum_invoices WHERE seller=$1 AND status='open'", me) >= 20:
                        raise FErr(400, "limit", "Не больше 20 открытых счетов")
                    await c.execute("INSERT INTO forum_invoices(seller,payer,amount,note) VALUES($1,$2,$3,$4)",
                                    me, other, n, str(d.get("note") or "").strip()[:200])
                elif act in ("pay", "cancel"):
                    who = "payer=$2" if act == "pay" else "(payer=$2 OR seller=$2)"
                    r = await c.fetchrow(f"UPDATE forum_invoices SET status=$3 WHERE id=$1 AND {who} AND status='open' RETURNING seller,amount",
                                         to_int(d.get("id")), me, "paid" if act == "pay" else "canceled")
                    if not r:
                        raise FErr(404, "not_found", "Счёт уже закрыт")
                    if act == "pay":
                        await _move(c, me, r["seller"], r["amount"])
                else:
                    raise FErr(400, "bad_input", "Неизвестное действие")
    rows = await P().fetch("SELECT * FROM forum_invoices WHERE (payer=$1 OR seller=$1) AND status='open' ORDER BY id DESC LIMIT 40", me)
    users = await F.users_map(list({r["seller"] if r["payer"] == me else r["payer"] for r in rows})) if rows else {}
    return J({"balance": await P().fetchval("SELECT balance FROM forum_wallet WHERE user_id=$1", me),
              "bills": [{"id": r["id"], "amount": r["amount"], "note": r["note"], "mine": r["seller"] == me,
                         "name": users[r["seller"] if r["payer"] == me else r["payer"]]["name"]} for r in rows]})


@api
async def a_catalog(request):
    """В каталоге только боты, которых владелец сам туда добавил."""
    me = request["fuid"]
    if request.method == "POST":
        d = await jbody(request)
        if not await P().fetchval("UPDATE forum_bots SET catalog=$3 WHERE bot_id=$1 AND owner_id=$2 RETURNING 1",
                                  to_int(d.get("id")), me, bool(d.get("on"))):
            raise FErr(404, "not_found", "Бот не найден")
    rows = await P().fetch("SELECT b.bot_id,b.owner_id,b.catalog,u.first_name,u.bio FROM forum_bots b JOIN users u ON u.user_id=b.bot_id "
                           "WHERE b.catalog OR b.owner_id=$1 ORDER BY (SELECT count(*) FROM forum_bot_chats c WHERE c.bot_id=b.bot_id) DESC LIMIT 100", me)
    names = await N.get_many("user", [r["bot_id"] for r in rows])
    return J({"bots": [{"id": r["bot_id"], "title": r["first_name"], "about": r["bio"] or "", "username": names.get(r["bot_id"], ""),
                        "mine": r["owner_id"] == me, "on": r["catalog"]} for r in rows]})


def install(r, A):
    for path, h in (("/pay", a_pay), ("/catalog", a_catalog)):
        r.add_get(A + path, h)
        r.add_post(A + path, h)
