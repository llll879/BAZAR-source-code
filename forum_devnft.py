"""Панель разработчика: все NFT-подарки и GIF-NFT — удалить, передать, выдать номер, вернуть на рынок."""
import forum as F, forum_gifts as G
from forum import FErr, J, api, jbody, to_int


async def need_dev(request):
    if not await F._is_dev(request["fuid"]):
        raise FErr(403, "forbidden", "Только разработчик")


async def target(v):
    uid = to_int(v)
    if not uid or not await F.P().fetchval("SELECT 1 FROM users WHERE user_id=$1", uid):
        raise FErr(400, "bad_user", "Пользователь не найден")
    return uid


@api
async def a_list(request):
    await need_dev(request)
    q = request.query.get("q", "").strip().lstrip("№").strip()[:40]
    off = max(0, to_int(request.query.get("offset")) or 0)
    if request.query.get("kind") == "gif":
        rows = await F.P().fetch("SELECT id,owner AS owner_id,title,status,price FROM forum_unft "
                                 "WHERE $1='' OR strpos(lower(title),lower($1))>0 OR id::text=$1 OR owner::text=$1 "
                                 "ORDER BY id DESC LIMIT 20 OFFSET $2", q, off)
        items = [{"id": r["id"], "title": r["title"], "info": f"#{r['id']} · {r['status']} · {r['price'] or 'не продаётся'}",
                  "img": f"/forum/api/nft/img/{r['id']}?t={__import__('forum_nft').sig(r['id'])}"} for r in rows]
    else:
        rows = await F.P().fetch("SELECT id,slug,serial,owner_id FROM forum_gift_items "
                                 "WHERE $1='' OR strpos(slug,lower($1))>0 OR serial::text=$1 OR owner_id::text=$1 "
                                 "ORDER BY id DESC LIMIT 20 OFFSET $2", q, off)
        items = [{"id": r["id"], "title": G._CAT["items"].get(r["slug"], {}).get("title", r["slug"]),
                  "info": f"№ {r['serial']}", "img": f"/forum/api/gifts/img/{r['slug']}"} for r in rows]
    um = await F.users_map([r["owner_id"] for r in rows])
    for it, r in zip(items, rows):
        it["owner"] = (um.get(r["owner_id"]) or {}).get("name") or str(r["owner_id"])
    slugs = [{"slug": k, "title": v["title"]} for k, v in G._CAT["items"].items()]
    return J({"items": items, "slugs": slugs})


@api
async def a_act(request):
    await need_dev(request)
    d = await jbody(request)
    kind, act, iid = d.get("kind"), d.get("act"), to_int(d.get("id"))
    to = await target(d.get("to")) if act == "give" else None
    async with F.P().acquire() as c, c.transaction():
        if kind == "gift" and act == "delete":
            r = await c.fetchrow("SELECT slug,serial FROM forum_gift_items WHERE id=$1 FOR UPDATE", iid)
            if not r:
                raise FErr(404, "not_found", "Уже удалён")
            # как будто не было: карточки в чатах, журнал, сам экземпляр; номер снова свободен
            await c.execute("DELETE FROM direct_messages WHERE id IN (SELECT msg_id FROM forum_msg_gifts WHERE item_id=$1)", iid)
            await c.execute("DELETE FROM forum_gift_log WHERE item_id=$1", iid)
            await c.execute("DELETE FROM forum_gift_items WHERE id=$1", iid)
            await c.execute("INSERT INTO forum_gift_free(slug,serial) VALUES($1,$2) ON CONFLICT DO NOTHING", r["slug"], r["serial"])
            return J({"ok": True})
        if kind == "gift" and act == "give":
            sql, args = ("UPDATE forum_gift_items SET owner_id=$2,hidden=FALSE,pin=NULL,pin_x=NULL,pin_y=NULL,received_at=now() "
                         "WHERE id=$1 RETURNING 1", (iid, to))
        elif kind == "gif" and act == "delete":
            sql, args = "DELETE FROM forum_unft WHERE id=$1 RETURNING 1", (iid,)
        elif kind == "gif" and act == "give":
            sql, args = "UPDATE forum_unft SET owner=$2,price=NULL,status='ok' WHERE id=$1 RETURNING 1", (iid, to)
        elif kind == "gif" and act == "market":
            price = to_int(d.get("price")) or 0
            if not 1 <= price <= 1_000_000:
                raise FErr(400, "bad", "Цена от 1 до 1 000 000")
            sql, args = ("UPDATE forum_unft SET owner=$2,price=$3,status='ok' WHERE id=$1 RETURNING 1",
                         (iid, request["fuid"], price))
        else:
            raise FErr(400, "bad", "Неизвестное действие")
        if not await c.fetchval(sql, *args):
            raise FErr(404, "not_found", "NFT не найден")
    return J({"ok": True})


@api
async def a_issue(request):
    """Бесплатно выдать конкретный свободный номер."""
    await need_dev(request)
    d = await jbody(request)
    slug, n = str(d.get("slug") or ""), to_int(d.get("serial")) or 0
    g, to = G._CAT["items"].get(slug), await target(d.get("to"))
    if not g or not 1 <= n <= (1_000_000 if g["regular"] else g["supply"]):
        raise FErr(400, "bad", "Нет такого подарка или номера")
    async with F.P().acquire() as c, c.transaction():
        last = await G.lock_counter(c, slug)
        if n > last:     # пропущенные номера остаются свободными
            await c.execute("INSERT INTO forum_gift_free(slug,serial) SELECT $1,generate_series($2::int,$3::int) ON CONFLICT DO NOTHING",
                            slug, last + 1, n - 1)
            await c.execute("UPDATE forum_gift_counter SET n=$2 WHERE slug=$1", slug, n)
        elif not await c.fetchval("DELETE FROM forum_gift_free WHERE slug=$1 AND serial=$2 RETURNING 1", slug, n):
            raise FErr(409, "taken", "Этот номер уже занят")
        await c.execute("INSERT INTO forum_gift_items(slug,serial,owner_id,creator_id,backdrop,symbol) VALUES($1,$2,$3,$4,$5,$6)",
                        slug, n, to, request["fuid"], G.pick_backdrop(), G.pick_symbol())
    return J({"ok": True})


def install(r, A):
    r.add_get(A + "/devnft/list", a_list)
    r.add_post(A + "/devnft/act", a_act)
    r.add_post(A + "/devnft/issue", a_issue)
