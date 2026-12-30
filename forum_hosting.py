"""Хостинг ботов за кварки. Чужой код запускается ТОЛЬКО в изолированном Docker-контейнере."""
import asyncio, json, logging, os, re, shutil
import aiohttp
import forum as F, forum_coins as C
from forum import FErr, J, api, jbody, to_int
from forum_plugins import unzip

PRICE, ROOT = 1000, os.path.abspath("hosting")
MAX = int(os.getenv("BOT_HOSTING_MAX", "20"))
MAINS = ("main.py", "bot.py", "main.js", "bot.js", "index.js")
# только github.com: адрес скачивания собираем сами, чужие хосты подставить нельзя
REPO = re.compile(r"https://github\.com/([A-Za-z0-9-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?(?:/tree/([A-Za-z0-9_./-]+?))?/?")
DDL = """CREATE TABLE IF NOT EXISTS forum_hosting(bot_id BIGINT PRIMARY KEY, main TEXT NOT NULL,
 until TIMESTAMPTZ NOT NULL, running BOOLEAN NOT NULL DEFAULT TRUE);
ALTER TABLE forum_hosting ADD COLUMN IF NOT EXISTS env TEXT NOT NULL DEFAULT '{}', ADD COLUMN IF NOT EXISTS repo TEXT,
 ADD COLUMN IF NOT EXISTS sha TEXT, ADD COLUMN IF NOT EXISTS auto BOOLEAN NOT NULL DEFAULT FALSE,
 ADD COLUMN IF NOT EXISTS checked TIMESTAMPTZ NOT NULL DEFAULT now();"""
DATA_MAX = 20_000_000

def enabled(): return os.getenv("BOT_HOSTING") == "1" and bool(shutil.which("docker"))

async def docker(*args, check=True):
    p = await asyncio.create_subprocess_exec("docker", *args, stdout=-1, stderr=-2)
    try: out, _ = await asyncio.wait_for(p.communicate(), 60)
    except asyncio.TimeoutError:
        p.kill(); raise FErr(503, "docker", "Сервер ботов не отвечает")
    if check and p.returncode:
        logging.error("docker: %s", out.decode(errors="replace"))
        raise FErr(503, "docker", "Не удалось запустить контейнер")
    return out.decode(errors="replace")

async def stop(bot): await docker("rm", "-f", f"bzbot-{bot}", check=False)

async def start(bot, main, env=None):
    token = await F.P().fetchval("SELECT token FROM forum_bots WHERE bot_id=$1", bot)
    if env is None:
        env = json.loads(await F.P().fetchval("SELECT env FROM forum_hosting WHERE bot_id=$1", bot) or "{}")
    data = f"{ROOT}/_data/{bot}"
    os.makedirs(data, exist_ok=True)
    os.chmod(data, 0o777)                       # контейнер работает под nobody
    await stop(bot)
    if len((await docker("ps", "-q", "--filter", "name=bzbot-")).split()) >= MAX:
        raise FErr(503, "full", "Свободных мест на сервере нет")
    await docker("network", "create", "-o", "com.docker.network.bridge.enable_icc=false", "bazar-bots", check=False)
    image, exe = ("node:22-slim", "node") if main.endswith(".js") else (os.getenv("BOT_IMAGE_PY", "python:3.12-slim"), "python")
    await docker("run", "-d", "--name", f"bzbot-{bot}", "--restart", "on-failure:5", "--network", "bazar-bots",
                 "--memory", "128m", "--memory-swap", "128m", "--cpus", "0.25", "--pids-limit", "64",
                 "--read-only", "--tmpfs", "/tmp:size=16m", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
                 "--user", "65534:65534", "--log-opt", "max-size=200k", "-e", f"BOT_TOKEN={token}",
                 "-e", f"BOT_API={F._base()}/forum/botapi/{token}", "-v", f"{ROOT}/{bot}:/app:ro", "-v", f"{data}:/data", "-e", "DATA_DIR=/data",
                 *[x for k, v in env.items() for x in ("-e", f"{k}={v}")], "-w", "/app", image, exe, main)

async def mine(me, bot):
    if not await F.P().fetchval("SELECT 1 FROM forum_bots WHERE bot_id=$1 AND owner_id=$2", bot, me):
        raise FErr(403, "forbidden", "Это не ваш бот")

async def pay(c, me, bot, main, renew=False):
    await c.execute("SELECT pg_advisory_xact_lock($1)", bot)
    if renew or not await c.fetchval("SELECT 1 FROM forum_hosting WHERE bot_id=$1 AND until>now()", bot):
        await C.add(c, me, -PRICE, "hosting")
        await c.execute("INSERT INTO forum_hosting(bot_id,main,until) VALUES($1,$2,now()+interval '30 days') ON CONFLICT(bot_id) "
                        "DO UPDATE SET until=GREATEST(forum_hosting.until,now())+interval '30 days'", bot, main)

def parse(url):
    m = REPO.fullmatch(url)
    if not m or m[2] in (".", "..") or ".." in (m[3] or ""):
        raise FErr(400, "bad_repo", "Нужна ссылка вида https://github.com/имя/репозиторий")
    return m

async def github(url, what="zipball", ref=None):
    """Архив репозитория или, при what="commits", номер последнего коммита."""
    m = parse(url)
    ref = ref or m[3] or ("HEAD" if what == "commits" else "")
    api_url = f"https://api.github.com/repos/{m[1]}/{m[2]}/{what}" + (f"/{ref}" if ref else "")
    headers = {"User-Agent": "BAZAR"}
    if what == "commits": headers["Accept"] = "application/vnd.github.sha"
    if os.getenv("GITHUB_TOKEN"): headers["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
    data = bytearray()
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=30)) as s, \
                s.get(api_url, headers=headers) as r:
            if r.status == 404: raise FErr(400, "bad_repo", "Репозиторий не найден или он закрытый")
            if r.status != 200: raise FErr(503, "github", "GitHub не отдал архив, попробуйте позже")
            async for chunk in r.content.iter_chunked(65536):
                data += chunk
                if len(data) > 2_000_000: raise FErr(400, "too_big", "Репозиторий больше 2 МБ")
    except (aiohttp.ClientError, asyncio.TimeoutError):
        raise FErr(503, "github", "Не удалось скачать с GitHub")
    return bytes(data)

def unpack(data, name):
    if name.endswith(".zip"): files = unzip(data)
    elif name.endswith((".py", ".js")): files = {"main" + name[-3:]: data}
    else: raise FErr(400, "bad", "Нужен .py, .js или .zip")
    main = next((x for x in MAINS if x in files), None)
    if not main: raise FErr(400, "bad", "В корне нужен один из файлов: " + ", ".join(MAINS))
    return files, main

def write(bot, files):
    folder = f"{ROOT}/{bot}"
    shutil.rmtree(folder, ignore_errors=True)
    for path, body in files.items():
        full = os.path.join(folder, path)
        os.makedirs(os.path.dirname(full), mode=0o755, exist_ok=True)
        with open(full, "wb") as out: out.write(body)
        os.chmod(full, 0o644)
    for d, _, _ in os.walk(folder): os.chmod(d, 0o755)

def size(path):
    total = 0
    try:
        for e in os.scandir(path):              # по ссылкам из бота не ходим
            total += size(e.path) if e.is_dir(follow_symlinks=False) else e.stat(follow_symlinks=False).st_size
    except OSError: pass
    return total

def clean_env(text):
    env = {}
    for line in str(text or "").splitlines():
        if not line.strip(): continue
        k, eq, v = line.partition("=")
        k = k.strip()
        if not eq or not re.fullmatch(r"[A-Z_][A-Z0-9_]{0,63}", k) or k.startswith("BOT_") or "\0" in v:
            raise FErr(400, "bad_env", "Строки вида KEY=значение, ключ заглавными латинскими, не начинается с BOT_")
        env[k] = v
    if len(env) > 20 or len(str(text)) > 8000: raise FErr(400, "bad_env", "Не больше 20 переменных и 8000 символов")
    return env

async def update():
    """Проверяет один репозиторий за раз (без токена GitHub даёт 60 запросов в час)."""
    r = await F.P().fetchrow("SELECT bot_id, repo, sha FROM forum_hosting WHERE auto AND running AND repo IS NOT NULL "
                             "AND until>now() AND checked<now()-interval '5 minutes' ORDER BY checked LIMIT 1")
    if not r: return
    bot = r["bot_id"]
    await F.P().execute("UPDATE forum_hosting SET checked=now() WHERE bot_id=$1", bot)
    sha = (await github(r["repo"], "commits")).decode().strip()
    if sha == r["sha"]: return
    files, main = unpack(await github(r["repo"], ref=sha), "repo.zip")
    write(bot, files)
    await start(bot, main)
    await F.P().execute("UPDATE forum_hosting SET sha=$2, main=$3 WHERE bot_id=$1", bot, sha, main)

@api
async def a_upload(request):
    me, f = request["fuid"], await request.post()
    bot, up = to_int(f.get("bot_id")), f.get("file")
    await mine(me, bot)
    if not enabled(): raise FErr(503, "off", "Хостинг ботов на сервере не включён")
    repo = str(f.get("repo") or "").strip()
    sha = None
    if repo:
        sha = (await github(repo, "commits")).decode().strip()
        data, name = await github(repo, ref=sha), "repo.zip"
    else:
        data = up.file.read(2_000_001) if hasattr(up, "file") else b""
        name = getattr(up, "filename", "").lower()
    if not data or len(data) > 2_000_000: raise FErr(400, "bad", "Нужен файл до 2 МБ")
    files, main = unpack(data, name)
    await C.ensure(me)
    async with F.P().acquire() as c, c.transaction():
        await pay(c, me, bot, main)
        await stop(bot)
        write(bot, files)
        env = json.loads(await c.fetchval("SELECT env FROM forum_hosting WHERE bot_id=$1", bot) or "{}")
        await start(bot, main, env)             # не запустился — оплата откатывается
        await c.execute("UPDATE forum_hosting SET main=$2, running=TRUE, repo=$3, sha=$4 WHERE bot_id=$1", bot, main, repo or None, sha)
    return J({"ok": True})

@api
async def a_act(request):
    me, d = request["fuid"], await jbody(request)
    bot, act = to_int(d.get("bot_id")), d.get("act")
    await mine(me, bot)
    r = await F.P().fetchrow("SELECT main, running, until>now() AS paid FROM forum_hosting WHERE bot_id=$1", bot)
    if not r or not enabled(): raise FErr(400, "none", "Сначала загрузите код")
    if act == "logs":
        state = await docker("inspect", "-f", "{{.State.Status}}, код {{.State.ExitCode}}, перезапусков {{.RestartCount}}", f"bzbot-{bot}", check=False)
        logs = await docker("logs", "--tail", "100", f"bzbot-{bot}", check=False)
        return J({"logs": f"Состояние: {state.strip()}\n\n{logs[-4000:]}"})
    if act == "term":                           # команда выполняется только внутри контейнера этого бота
        cmd = str(d.get("cmd") or "")[:500]
        if not cmd.strip() or "\0" in cmd: raise FErr(400, "bad", "Введите команду")
        out = await docker("exec", f"bzbot-{bot}", "sh", "-c", 'timeout 10 sh -c "$0" 2>&1 | head -c 4000', cmd, check=False)
        return J({"out": out})
    if act == "settings":
        env = clean_env(d.get("env"))
        await F.P().execute("UPDATE forum_hosting SET env=$2, auto=$3 WHERE bot_id=$1", bot, json.dumps(env), bool(d.get("auto")))
        if r["paid"] and r["running"]: await start(bot, r["main"])
        return J({"ok": True})
    if act == "renew":
        async with F.P().acquire() as c, c.transaction(): await pay(c, me, bot, r["main"], True)
    elif act in ("start", "stop"):
        if act == "start":
            if not r["paid"]: raise FErr(402, "expired", "Срок закончился — продлите")
            await start(bot, r["main"])
        else: await stop(bot)
        await F.P().execute("UPDATE forum_hosting SET running=$2 WHERE bot_id=$1", bot, act == "start")
    return J({"ok": True})

@api
async def a_list(request):
    rows = await F.P().fetch("SELECT b.bot_id, b.token, u.first_name, h.main, h.env, h.auto, h.repo, h.until, h.running, h.until>now() AS paid FROM forum_bots b "
                             "JOIN users u ON u.user_id=b.bot_id LEFT JOIN forum_hosting h USING(bot_id) WHERE b.owner_id=$1", request["fuid"])
    return J({"on": enabled(), "base": F._base(), "bots": [{"id": str(r["bot_id"]), "name": r["first_name"], "token": r["token"], "main": r["main"] or "main.py", "env": "\n".join(f"{k}={v}" for k, v in json.loads(r["env"] or "{}").items()),
              "auto": bool(r["auto"]), "repo": r["repo"] or "", "paid": bool(r["paid"]),
              "running": bool(r["running"] and r["paid"]), "until": r["until"].timestamp() if r["until"] else 0} for r in rows]})

async def watchdog():
    while True:
        try:
            if enabled():
                for r in await F.P().fetch("SELECT bot_id FROM forum_hosting h WHERE running AND (until<now() OR NOT EXISTS"
                                           "(SELECT 1 FROM forum_bots b WHERE b.bot_id=h.bot_id))"):
                    await stop(r["bot_id"])
                    await F.P().execute("UPDATE forum_hosting SET running=FALSE WHERE bot_id=$1", r["bot_id"])
                for r in await F.P().fetch("SELECT bot_id FROM forum_hosting WHERE running"):
                    if size(f"{ROOT}/_data/{r['bot_id']}") > DATA_MAX:
                        await stop(r["bot_id"])
                        await F.P().execute("UPDATE forum_hosting SET running=FALSE WHERE bot_id=$1", r["bot_id"])
                await update()
        except Exception: logging.exception("hosting watchdog")
        await asyncio.sleep(60)

def install(r, A):
    r.add_get(A + "/hosting", a_list); r.add_post(A + "/hosting/upload", a_upload); r.add_post(A + "/hosting/act", a_act)
