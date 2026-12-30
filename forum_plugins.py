# -*- coding: utf-8 -*-
"""Плагины: скачивание документации (для людей и для ИИ). Сами плагины живут на устройстве (tools/plugins)."""
import asyncio
import base64
import hashlib
import io
import ipaddress
import json
import os
import re
import time
import zipfile

import aiohttp
from aiohttp.resolver import DefaultResolver
from yarl import URL
from PIL import Image

from aiohttp import web

ROOT = os.path.dirname(os.path.abspath(__file__))
DOCS = {"human": ("PLUGINS.md", "BAZAR-plugins.md"), "ai": ("PLUGINS_AI.md", "BAZAR-plugins-AI.md")}


async def a_docs(request):
    item = DOCS.get(request.match_info["kind"])
    if not item:
        raise web.HTTPNotFound()
    with open(os.path.join(ROOT, item[0]), "rb") as f:
        body = f.read()
    return web.Response(body=body, content_type="text/markdown", charset="utf-8",
                        headers={"Content-Disposition": f'attachment; filename="{item[1]}"'})


class _Public(DefaultResolver):
    """Только публичные адреса: ссылка не должна доставать внутреннюю сеть сервера."""
    async def resolve(self, host, port=0, family=0):
        res = await super().resolve(host, port, family)
        if not all(ipaddress.ip_address(x["host"]).is_global for x in res):
            raise OSError("private address")
        return res


_last = {}


def unzip(data):
    from forum import FErr
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
        items = [i for i in z.infolist() if not i.is_dir() and not i.filename.startswith("__MACOSX/")]
        if not 0 < len(items) <= 100 or sum(i.file_size for i in items) > 3_000_000:
            raise ValueError
        names = [i.filename for i in items]
        if any(n.startswith("/") or "\\" in n or ".." in n.split("/") for n in names):
            raise ValueError
        top = names[0].split("/")[0] + "/"          # «Download ZIP» с GitHub кладёт всё в одну папку
        cut = len(top) if all(n.startswith(top) for n in names) else 0
        return {i.filename[cut:]: z.read(i) for i in items}
    except Exception:
        raise FErr(400, "bad_zip", "Архив повреждён, слишком большой или с недопустимыми путями")


def _icon(raw):
    im = Image.open(io.BytesIO(raw))
    if max(im.size) > 2048:
        raise ValueError
    im = im.convert("RGBA")
    im.thumbnail((96, 96))
    out = io.BytesIO()
    im.save(out, "WEBP", quality=80)
    return "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()


def install(r, A):
    from forum import FErr, J, api, jbody

    @api
    async def a_fetch(request):
        uid = request["fuid"]
        if time.monotonic() - _last.get(uid, 0) < 5:
            raise FErr(429, "too_fast", "Подождите пару секунд")
        _last[uid] = time.monotonic()
        try:
            url = URL(str((await jbody(request)).get("url")))
            if url.host == "github.com" and "/blob/" in url.path:
                url = URL("https://raw.githubusercontent.com" + url.path.replace("/blob/", "/", 1))
            if url.scheme != "https" or url.port != 443 or not url.host or ":" in url.host or url.host.replace(".", "").isdigit():
                raise ValueError
            conn = aiohttp.TCPConnector(resolver=_Public())
            async with aiohttp.ClientSession(connector=conn, timeout=aiohttp.ClientTimeout(total=10)) as s:
                async with s.get(url, allow_redirects=False) as resp:
                    if resp.status != 200:
                        raise ValueError
                    buf = bytearray()
                    async for chunk in resp.content.iter_chunked(65536):
                        buf += chunk
                        if len(buf) > 600_000:
                            raise ValueError
            return J({"code": buf.decode("utf-8-sig")})
        except Exception:
            raise FErr(400, "bad_link", "Не удалось скачать. Нужна прямая https-ссылка на файл плагина")

    r.add_post(A + "/plugins/fetch", a_fetch)

    @api
    async def a_repo(request):
        uid = request["fuid"]
        if time.monotonic() - _last.get(uid, 0) < 5:
            raise FErr(429, "too_fast", "Подождите пару секунд")
        _last[uid] = time.monotonic()
        files = None
        if request.content_type.startswith("multipart/"):
            up = (await request.post()).get("file")
            files = unzip(up.file.read(3_000_001))
            owner, repo, base = "я", up.filename.rsplit(".", 1)[0], ""
        else:
            m = re.match(r"^(?:https://)?github\.com/([\w-]+)/([\w.-]+?)(?:\.git)?(?:/tree/([\w.-]+))?/?$",
                         str((await jbody(request)).get("url")).strip())
            if not m:
                raise FErr(400, "bad_link", "Нужна ссылка вида https://github.com/имя/репозиторий")
            owner, repo, ref = m[1], m[2], m[3] or "HEAD"
            base = f"https://raw.githubusercontent.com/{owner}/{repo}/{ref}/"

        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as s:
            async def get(path, cap=150_000):
                if not isinstance(path, str) or ".." in path or not re.fullmatch(r"[\w./-]{1,100}", path):
                    raise FErr(400, "bad_repo", "Недопустимое имя файла в plugin.json")
                if files is not None:
                    data = files.get(path.lstrip("/"))
                    if data is not None and len(data) > cap:
                        raise FErr(400, "bad_repo", "Файл в архиве слишком большой: " + path)
                    return data
                async with s.get(base + path.lstrip("/"), allow_redirects=False) as resp:
                    if resp.status == 404:
                        return None
                    if resp.status != 200:
                        raise FErr(502, "github", "GitHub сейчас не отвечает")
                    buf = bytearray()
                    async for chunk in resp.content.iter_chunked(65536):
                        buf += chunk
                        if len(buf) > cap:
                            raise FErr(400, "bad_repo", "Файл в репозитории слишком большой: " + path)
                    return bytes(buf)

            try:
                meta = json.loads(await get("plugin.json", 20_000) or b"{}")
                names = meta.get("files")
                if not names:
                    for name in ("plugin.js", "main.js", "index.js"):
                        if await get(name) is not None:
                            names = [name]
                            break
                if not isinstance(names, list) or not 0 < len(names) <= 20:
                    raise FErr(400, "bad_repo", "Нет кода: добавьте plugin.js или список files в plugin.json")
                js, css, total = [], [], 0
                for name in names:
                    data = await get(name)
                    if data is None:
                        raise FErr(400, "bad_repo", "Нет файла " + name)
                    total += len(data)
                    if total > 150_000:
                        raise FErr(400, "bad_repo", "Плагин больше 150 КБ")
                    (css if name.endswith(".css") else js).append(data.decode("utf-8-sig"))
                icon = ""
                raw = await get(meta.get("icon") or "icon.png", 2_000_000)
                if raw:
                    icon = await asyncio.to_thread(_icon, raw)
            except FErr:
                raise
            except Exception:
                raise FErr(400, "bad_repo", "Не удалось собрать: проверьте plugin.json, картинку и что репозиторий публичный")

        if css:
            js.insert(0, "bazar.theme(%s);" % json.dumps("\n".join(css)))
        code = "\n;\n".join(js)
        old = dict(re.findall(r"//\s*@(name|version|author|description|permissions)[ \t]+(.+)", code))
        head = {k: " ".join(str(meta.get(k) or old.get(k) or d).split())[:200] for k, d in
                (("name", repo), ("version", "1.0"), ("author", owner), ("description", ""), ("permissions", ""))}
        slug = re.sub(r"[^a-z0-9]+", "-", f"gh-{owner}-{repo}".lower())[:31]
        head["id"] = slug + "-" + hashlib.sha1(f"{owner}/{repo}".lower().encode()).hexdigest()[:8]
        return J({"meta": head, "code": code, "icon": icon})

    r.add_post(A + "/plugins/repo", a_repo)
    r.add_get(A + "/plugins/docs/{kind}", a_docs)     # под /forum/api/ — чтобы CORS работал и для APK


DDL = """
CREATE TABLE IF NOT EXISTS forum_store(id TEXT PRIMARY KEY, owner BIGINT NOT NULL, name TEXT NOT NULL, about TEXT NOT NULL,
    code TEXT NOT NULL, rev INT NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS forum_plugin_sync(user_id BIGINT PRIMARY KEY, data TEXT NOT NULL, ts BIGINT NOT NULL);
"""


def install_store(r, A):
    import forum as F
    from forum import FErr, J, api, jbody

    @api
    async def a_store(request):
        me, db = request["fuid"], F.P()
        if request.method == "POST":
            d = await jbody(request)
            if not F.bm.rate_ok(("store", me), 3):
                raise FErr(429, "too_fast", "Подождите пару секунд")
            if d.get("delete"):
                await db.execute("DELETE FROM forum_store WHERE id=$1 AND (owner=$2 OR $3)", str(d["delete"]), me, await F._is_dev(me))
            else:
                code = str(d.get("code") or "")
                h = dict(re.findall(r"//\s*@(id|name|description)[ \t]+(.+)", code))
                pid = h.get("id", "").strip()
                if not re.fullmatch(r"[a-z0-9-]{2,40}", pid) or not h.get("name") or len(code) > 200_000:
                    raise FErr(400, "bad_plugin", "Нужны @id и @name, до 200 000 символов")
                if await db.fetchval("SELECT count(*) FROM forum_store WHERE owner=$1 AND id<>$2", me, pid) >= 20:
                    raise FErr(400, "limit", "Не больше 20 плагинов")
                if not await db.fetchval(
                        "INSERT INTO forum_store(id,owner,name,about,code) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE "
                        "SET name=$3, about=$4, code=$5, rev=forum_store.rev+1 WHERE forum_store.owner=$2 RETURNING rev",
                        pid, me, h["name"].strip()[:60], h.get("description", "").strip()[:200], code):
                    raise FErr(403, "taken", "Этот @id занят другим автором")
        one = request.query.get("id")
        if one:
            row = await db.fetchrow("SELECT code,rev FROM forum_store WHERE id=$1", one)
            if not row:
                raise FErr(404, "not_found", "Плагина больше нет")
            return J(dict(row))
        rows = await db.fetch("SELECT id,name,about,rev,owner FROM forum_store ORDER BY name LIMIT 200")
        return J({"items": [{"id": x["id"], "name": x["name"], "about": x["about"], "rev": x["rev"], "mine": x["owner"] == me} for x in rows]})

    @api
    async def a_sync(request):
        me, db = request["fuid"], F.P()
        if request.method == "POST":
            d = await jbody(request)
            data = json.dumps(d.get("list"), ensure_ascii=False)
            if not isinstance(d.get("list"), list) or len(data) > 900_000:
                raise FErr(400, "too_big", "Плагины не помещаются в синхронизацию")
            await db.execute("INSERT INTO forum_plugin_sync VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET data=$2, ts=$3 "
                             "WHERE forum_plugin_sync.ts < $3", me, data, int(time.time() * 1000))
        row = await db.fetchrow("SELECT data,ts FROM forum_plugin_sync WHERE user_id=$1", me)
        return J({"uid": me, "ts": row["ts"] if row else 0, "list": json.loads(row["data"]) if row else []})

    for path, h in (("/plugins/store", a_store), ("/plugins/sync", a_sync)):
        r.add_get(A + path, h)
        r.add_post(A + path, h)
