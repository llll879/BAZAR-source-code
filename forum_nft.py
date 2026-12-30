"""Свои NFT из GIF: модерация и рынок за кварки."""
import asyncio, hashlib, hmac, io, secrets
from aiohttp import web
from PIL import Image
import forum as F, forum_coins as C
from forum import FErr, J, api, jbody, to_int
from forum_gifs import gif_info

PRICE, MAX = 1000, 3 * 1024 * 1024
KEY = secrets.token_bytes(32)
DDL = """CREATE TABLE IF NOT EXISTS forum_unft(id SERIAL PRIMARY KEY, owner BIGINT NOT NULL, creator BIGINT NOT NULL,
 title TEXT NOT NULL, data BYTEA NOT NULL, thumb BYTEA NOT NULL, sha TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'wait',
 paid BIGINT NOT NULL, price BIGINT CHECK(price>0), created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS forum_unft_sha ON forum_unft(sha) WHERE status<>'no';
CREATE INDEX IF NOT EXISTS forum_unft_list ON forum_unft(status, owner, id DESC);"""

def sig(i): return hmac.new(KEY, str(i).encode(), hashlib.sha256).hexdigest()[:24]

def thumb(data):
    im = Image.open(io.BytesIO(data))
    if im.format != "GIF" or max(im.size) > 1024: raise ValueError
    im.seek(0); im = im.convert("RGBA"); im.thumbnail((240, 240))
    out = io.BytesIO(); im.save(out, "WEBP", quality=75); return out.getvalue()

@api
async def a_create(request):
    me, f = request["fuid"], await request.post()
    title, up = str(f.get("title") or "").strip()[:40], f.get("file")
    data = up.file.read(MAX + 1) if hasattr(up, "file") else b""
    if not title or len(data) > MAX or not gif_info(data): raise FErr(400, "bad", "Нужны название и GIF до 3 МБ")
    try: small = await asyncio.to_thread(thumb, data)
    except Exception: raise FErr(400, "bad", "GIF повреждён или больше 1024 px")
    sha = hashlib.sha256(data).hexdigest()
    await C.ensure(me)
    async with F.P().acquire() as c, c.transaction():
        paid = 0 if await C.is_endless(c, me) else PRICE
        if not await c.fetchval("INSERT INTO forum_unft(owner,creator,title,data,thumb,sha,paid) VALUES($1,$1,$2,$3,$4,$5,$6) "
                                "ON CONFLICT DO NOTHING RETURNING id", me, title, data, small, sha, paid):
            raise FErr(400, "dup", "Такой GIF уже есть")
        await C.add(c, me, -PRICE, "nft_create")
    return J({"ok": True})

@api
async def a_list(request):
    me, tab, off = request["fuid"], request.query.get("tab"), max(0, to_int(request.query.get("offset")) or 0)
    mod = await F.bm.is_main(me)
    where = {"mine": "owner=$1", "mod": "status='wait' AND $1::bigint>0"}.get(tab, "status='ok' AND price IS NOT NULL AND $1::bigint>0")
    if tab == "mod" and not mod: raise FErr(403, "forbidden", "Только главные админы")
    rows = await F.P().fetch(f"SELECT id,owner,title,status,price FROM forum_unft WHERE {where} ORDER BY id DESC LIMIT 20 OFFSET $2", me, off)
    return J({"mod": mod, "dev": await F._is_dev(me), "items": [{"id": r["id"], "title": r["title"], "status": r["status"], "price": r["price"],
              "mine": r["owner"] == me, "q": f"/forum/api/nft/img/{r['id']}?t={sig(r['id'])}"} for r in rows]})

async def a_img(request):
    i = to_int(request.match_info["id"])
    if not i or not hmac.compare_digest(request.query.get("t", ""), sig(i)): raise web.HTTPNotFound()
    anim = request.query.get("gif") == "1"
    b = await F.P().fetchval(f"SELECT {'data' if anim else 'thumb'} FROM forum_unft WHERE id=$1", i)
    if b is None: raise web.HTTPNotFound()
    return web.Response(body=b, content_type="image/gif" if anim else "image/webp",
                        headers={"Cache-Control": "private, max-age=604800", "X-Content-Type-Options": "nosniff"})

@api
async def a_moderate(request):
    if not await F.bm.is_main(request["fuid"]): raise FErr(403, "forbidden", "Только главные админы")
    d = await jbody(request)
    async with F.P().acquire() as c, c.transaction():
        r = await c.fetchrow("UPDATE forum_unft SET status=$2 WHERE id=$1 AND status='wait' RETURNING owner,paid",
                             to_int(d.get("id")), "ok" if d.get("ok") is True else "no")
        if r and d.get("ok") is not True and r["paid"]: await C.add(c, r["owner"], r["paid"], "nft_refund")
    return J({"ok": True})

@api
async def a_price(request):
    d = await jbody(request); p = to_int(d.get("price")) or 0
    if not 0 <= p <= 1_000_000: raise FErr(400, "bad", "Цена от 1 до 1 000 000")
    if not await F.P().fetchval("UPDATE forum_unft SET price=$3 WHERE id=$1 AND owner=$2 AND status='ok' RETURNING 1",
                                to_int(d.get("id")), request["fuid"], p or None):
        raise FErr(403, "forbidden", "Это нельзя выставить")
    return J({"ok": True})

@api
async def a_buy(request):
    me, d = request["fuid"], await jbody(request)
    await C.ensure(me)
    async with F.P().acquire() as c, c.transaction():
        r = await c.fetchrow("SELECT id,owner,price FROM forum_unft WHERE id=$1 AND status='ok' FOR UPDATE", to_int(d.get("id")))
        if not r or r["price"] is None or r["price"] != to_int(d.get("price")) or r["owner"] == me:
            raise FErr(409, "changed", "Лот изменился или уже продан")
        await C.add(c, me, -r["price"], "nft_buy")
        await C.add(c, r["owner"], r["price"], "nft_sale")
        await c.execute("UPDATE forum_unft SET owner=$2, price=NULL WHERE id=$1", r["id"], me)
    return J({"ok": True})

def install(r, A):
    r.add_get(A + "/nft/list", a_list); r.add_get(A + "/nft/img/{id}", a_img)
    for name, fn in (("create", a_create), ("moderate", a_moderate), ("price", a_price), ("buy", a_buy)):
        r.add_post(A + "/nft/" + name, fn)
