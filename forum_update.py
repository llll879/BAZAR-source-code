"""Обновления приложения: разработчик подтверждает сборку — у всех появляется «Обновить BAZAR»."""
import os

import aiohttp

import forum as F

# репозиторий, в Releases которого GitHub Actions складывает APK
REPO = os.getenv("UPDATE_REPO", "llll879/Jins-forum")
_ready = False


async def db():
    global _ready
    if not _ready:
        await F.P().execute(
            "CREATE TABLE IF NOT EXISTS forum_releases(version bigint PRIMARY KEY, url text NOT NULL, "
            "notes text NOT NULL, created_at timestamptz NOT NULL DEFAULT now())")
        _ready = True
    return F.P()


@F.api(auth=False)
async def a_update(request):
    rows = await (await db()).fetch("SELECT version,url,notes,created_at FROM forum_releases ORDER BY version DESC LIMIT 20")
    return F.J({"releases": [{"version": r["version"], "url": r["url"], "notes": r["notes"],
                              "date": r["created_at"].strftime("%d.%m.%Y")} for r in rows]})


async def need_dev(request):
    if not await F._is_dev(request["fuid"]):
        raise F.FErr(403, "forbidden", "Только для разработчика")


@F.api
async def a_candidate(request):
    """Свежая сборка из GitHub — чтобы заполнить форму подтверждения."""
    await need_dev(request)
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as s:
            async with s.get(f"https://api.github.com/repos/{REPO}/releases?per_page=10") as res:
                data = await res.json()
        for rel in data:
            tag = rel.get("tag_name", "")
            apk = next((a for a in rel.get("assets", []) if a["name"].endswith(".apk")), None)
            if apk and tag.startswith("build-") and tag[6:].isdigit():
                return F.J({"version": int(tag[6:]), "url": apk["browser_download_url"], "notes": rel.get("body") or ""})
    except Exception:
        F.log.warning("update: GitHub недоступен", exc_info=True)
    return F.J({})


@F.api
async def a_publish(request):
    await need_dev(request)
    d = await request.json()
    version = F.to_int(d.get("version"))
    url, notes = str(d.get("url") or "").strip(), str(d.get("notes") or "").strip()[:4000]
    if not version or version < 1 or not url.startswith("https://") or not notes:
        raise F.FErr(400, "bad", "Нужны номер сборки, ссылка https на APK и список изменений")
    await (await db()).execute(
        "INSERT INTO forum_releases(version,url,notes) VALUES($1,$2,$3) "
        "ON CONFLICT(version) DO UPDATE SET url=$2, notes=$3", version, url, notes)
    return F.J({"ok": True})


def install(r, A):
    r.add_get(A + "/update", a_update)
    r.add_get(A + "/update/candidate", a_candidate)
    r.add_post(A + "/update/publish", a_publish)
