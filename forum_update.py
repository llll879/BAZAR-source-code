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
        await F.P().execute("ALTER TABLE forum_releases ADD COLUMN IF NOT EXISTS covered text NOT NULL DEFAULT ''")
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


def bullets(text):
    return [x.strip() for x in (text or "").splitlines() if x.strip().startswith("- ")]


async def pending(bodies):
    """Всё, что ещё не выпущено: из сборок GitHub и CHANGELOG.md на сервере, без повторов."""
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "CHANGELOG.md"), encoding="utf-8") as f:
            bodies = bodies + [f.read()]
    except OSError:
        pass
    done = set()
    for r in await (await db()).fetch("SELECT notes,covered FROM forum_releases"):
        done.update(bullets(r["notes"]) + bullets(r["covered"]))
    return "\n".join(dict.fromkeys(x for body in bodies for x in bullets(body) if x not in done))


@F.api
async def a_candidate(request):
    """Форма выпуска: свежая сборка из GitHub и накопившиеся изменения."""
    await need_dev(request)
    found, bodies, problem = {}, [], ""
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as s:
            async with s.get(f"https://api.github.com/repos/{REPO}/releases?per_page=30") as res:
                status, data = res.status, await res.json()
        if status == 404:
            problem = f"Репозиторий {REPO} не найден или закрыт. Проверьте UPDATE_REPO и сделайте его публичным."
        elif status != 200:
            problem = f"GitHub ответил ошибкой {status}, попробуйте позже."
        else:
            builds = []
            for rel in data:
                tag = rel.get("tag_name", "")
                apk = next((a for a in rel.get("assets", []) if a["name"].endswith(".apk")), None)
                if apk and tag.startswith("build-") and tag[6:].isdigit():
                    builds.append((int(tag[6:]), apk["browser_download_url"], rel.get("body") or ""))
            builds.sort(reverse=True)
            bodies = [b[2] for b in builds]
            if builds:
                found = {"version": builds[0][0], "url": builds[0][1]}
            else:
                problem = f"В {REPO} нет сборок. Залейте новые файлы и проверьте вкладку Actions: сборка должна стать зелёной."
    except Exception:
        F.log.warning("update: GitHub недоступен", exc_info=True)
        problem = "Сервер не смог связаться с GitHub."
    return F.J({**found, "notes": await pending(bodies), "problem": problem})


@F.api
async def a_publish(request):
    await need_dev(request)
    d = await request.json()
    version = F.to_int(d.get("version"))
    url, notes = str(d.get("url") or "").strip(), str(d.get("notes") or "").strip()[:4000]
    if not version or version < 1 or not url.startswith("https://") or not notes:
        raise F.FErr(400, "bad", "Нужны номер сборки, ссылка https на APK и список изменений")
    await (await db()).execute(
        "INSERT INTO forum_releases(version,url,notes,covered) VALUES($1,$2,$3,$4) "
        "ON CONFLICT(version) DO UPDATE SET url=$2, notes=$3, covered=$4", version, url, notes, str(d.get("covered") or "")[:20000])
    return F.J({"ok": True})


def install(r, A):
    r.add_get(A + "/update", a_update)
    r.add_get(A + "/update/candidate", a_candidate)
    r.add_post(A + "/update/publish", a_publish)
