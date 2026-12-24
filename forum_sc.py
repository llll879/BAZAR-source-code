"""BAZAR WAVE: SoundCloud (НЕОФИЦИАЛЬНО, без ключей разработчика).

Работает через тот же публичный api-v2, что и сайт soundcloud.com: client_id берётся со страницы сайта
(или из переменной SC_CLIENT_ID, если задали вручную). Это нарушает условия использования SoundCloud и может
перестать работать при любом изменении сайта — поэтому всё изолировано в этом файле, а ошибки не роняют Яндекс.
id треков в плеере: "s" + число; id исполнителей: "s" + число.
Треки без прогрессивного mp3 (только HLS) сервер собирает из кусочков в один файл. DRM не играется.
"""
from __future__ import annotations

import asyncio
import logging
import os
import re
import time
from urllib.parse import urljoin

import aiohttp

log = logging.getLogger("forum.sc")

API = "https://api-v2.soundcloud.com"
SITE = "https://soundcloud.com"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

_cid = {"v": os.getenv("SC_CLIENT_ID", "").strip(), "ts": 0.0, "fixed": bool(os.getenv("SC_CLIENT_ID", "").strip())}


def _ses():
    return aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=12), trust_env=False,
                                 headers={"User-Agent": UA, "Accept": "application/json, text/html, */*"})


async def _scrape_cid():
    async with _ses() as s:
        async with s.get(SITE, proxy=_proxy()) as r:
            page = await r.text()
        urls = re.findall(r'<script[^>]+src="(https://a-v2\.sndcdn\.com/assets/[^"]+\.js)"', page)
        for u in reversed(urls):                       # client_id обычно в одном из последних бандлов
            try:
                async with s.get(u, proxy=_proxy()) as r:
                    js = await r.text()
            except Exception:
                continue
            m = re.search(r'client_id\s*[:=]\s*"([A-Za-z0-9]{20,40})"', js)
            if m:
                return m.group(1)
    return ""


async def client_id(force=False):
    if _cid["fixed"]:
        return _cid["v"]
    if force or not _cid["v"] or time.monotonic() - _cid["ts"] > 6 * 3600:
        v = await _scrape_cid()
        if v:
            _cid["v"], _cid["ts"] = v, time.monotonic()
        elif not _cid["v"]:
            raise RuntimeError("не удалось получить client_id SoundCloud")
    return _cid["v"]


async def _get(path, params=None, full=None):
    """GET с автообновлением client_id при 401/403."""
    for attempt in (0, 1):
        cid = await client_id(force=attempt == 1)
        p = dict(params or {})
        p["client_id"] = cid
        async with _ses() as s:
            async with s.get(full or (API + path), params=p, proxy=_proxy()) as r:
                if r.status in (401, 403) and attempt == 0 and not _cid["fixed"]:
                    continue
                if r.status != 200:
                    raise RuntimeError("soundcloud %s" % r.status)
                return await r.json(content_type=None)
    raise RuntimeError("soundcloud: нет доступа")


def _img(u, size="t300x300"):
    if not u:
        return ""
    return re.sub(r"-(large|crop|t\d+x\d+|badge|small|tiny|mini)\.", "-%s." % size, u, count=1)


def _proxy():
    """SC_PROXY=http://логин:пароль@адрес:порт — если SoundCloud не открывается с IP сервера."""
    return os.getenv("SC_PROXY", "").strip() or None


def _candidates(t):
    """Все играбельные потоки, лучшие первыми: HLS AAC, прогрессивный mp3, HLS mp3. DRM, отрывки и opus пропускаем."""
    out = []
    for tc in ((t.get("media") or {}).get("transcodings") or []):
        f = tc.get("format") or {}
        proto, kind = f.get("protocol"), (tc.get("preset") or "") + " " + (f.get("mime_type") or "")
        if tc.get("snipped") or not tc.get("url") or "opus" in kind or "ogg" in kind:
            continue
        if tc.get("duration") and t.get("full_duration") and tc["duration"] < t["full_duration"] * 0.8:
            continue                            # отрывок вместо всей песни
        if proto == "progressive":
            out.append((2, tc))
        elif proto == "hls":                    # «…-encrypted-hls» (DRM) сюда не попадает
            out.append((3 if ("aac" in kind or "mp4" in kind) else 1, tc))
    return [tc for _, tc in sorted(out, key=lambda x: -x[0])]


def _playable(t):
    return bool(_candidates(t))


def norm(tracks):
    out = []
    for t in tracks or []:
        try:
            if not t or t.get("kind", "track") != "track" or not t.get("id"):
                continue
            if t.get("policy") in ("BLOCK", "SNIP") or not _playable(t):
                continue
            u = t.get("user") or {}
            uid = ("s" + str(u["id"])) if u.get("id") else ""
            name = (u.get("username") or "")[:200]
            out.append({"id": "s" + str(t["id"]), "ai": uid, "ax": [[uid, name]] if uid and name else [],
                        "t": (t.get("title") or "")[:200], "a": name,
                        "img": _img(t.get("artwork_url") or u.get("avatar_url") or ""),
                        "d": max(0, int((t.get("duration") or 0) // 1000)), "u": ""})
        except Exception:
            continue
    return out


async def search_tracks(q, limit=20):
    d = await _get("/search/tracks", {"q": q, "limit": min(limit, 40)})
    return norm(d.get("collection"))


# --- поиск той же песни (замена, когда Яндекс не отдал трек) -------------------------------------------------
_TR = dict(zip("абвгдежзийклмнопрстуфхцчшщъыьэюя",
               "a b v g d e zh z i y k l m n o p r s t u f h ts ch sh sch _ y _ e yu ya".split(" ")))
# пометки «это не оригинал»: годятся, только если такая же есть в названии самой песни
_ALTERED = re.compile(r"minus|минус|instrumental|инструментал|\binst\b|karaoke|караоке|без слов|no vocal|acapella|акапелл|"
                      r"remix|ремикс|\brmx\b|slowed|sped|speed ?up|nightcore|reverb|\b8d\b|bass ?boost|cover|кавер|"
                      r"\blive\b|type ?beat|remake|mash ?up|preview|snippet|сниппет|отрывок", re.I)


def _words(x) -> set:
    """Слова латиницей: «Моргенштерн» и «MORGENSHTERN» должны совпадать."""
    x = str(x or "").lower().replace("ё", "е")
    x = "".join(_TR.get(c, c).replace("_", "") for c in x)
    return set(re.findall(r"[a-z0-9]+", x))


def rank(found, artists, title, sec) -> list:
    """Подходящие треки, лучшие первыми. found — сырые объекты SoundCloud."""
    want, names, scored = _words(title), [_words(a) for a in artists if _words(a)], []
    for t in found:
        u, pm = t.get("user") or {}, t.get("publisher_metadata") or {}
        name, d = t.get("title") or "", (t.get("duration") or 0) / 1000
        have, who = _words(name), _words(u.get("username")) | _words(pm.get("artist"))
        if not want or not want <= have or abs(d - sec) > 7:
            continue
        if names and not any(n <= (have | who) for n in names):
            continue
        extra = {m.lower() for m in _ALTERED.findall(name)} - {m.lower() for m in _ALTERED.findall(title)}
        if extra or t.get("policy") in ("BLOCK", "SNIP") or not _playable(t):
            continue
        official = any(n <= who for n in names)
        score = (4 if official and u.get("verified") else 0) + (3 if official else 0)
        score += len(str(int(t.get("playback_count") or 0)))          # перезаливы с минусом обычно мало слушают
        score -= abs(d - sec) * 0.3 + len(have - want - set().union(*names, set())) * 0.3
        scored.append((score, t))
    return [t for _, t in sorted(scored, key=lambda x: -x[0])]


async def find_same(artists, title, sec) -> list:
    """id треков SoundCloud с той же песней, лучшие первыми."""
    main = artists[0] if artists else ""
    seen = {}

    async def look(q):
        d = await _get("/search/tracks", {"q": q.strip(), "limit": 30})
        for t in d.get("collection") or []:
            if t.get("id"):
                seen[t["id"]] = t

    await look(f"{main} {title}")
    best = rank(seen.values(), artists, title, sec)
    if not best:
        await asyncio.gather(look(f"{title} {main}"), look(title))
        best = rank(seen.values(), artists, title, sec)
    return [str(t["id"]) for t in best]


async def search_artists(q, limit=6):
    d = await _get("/search/users", {"q": q, "limit": limit})
    return [{"id": "s" + str(u["id"]), "name": (u.get("username") or "")[:200], "img": _img(u.get("avatar_url"), "t200x200")}
            for u in (d.get("collection") or []) if u.get("id") and u.get("username")]


async def chart(kind="top", genre="soundcloud:genres:all-music", limit=30):
    d = await _get("/charts", {"kind": kind if kind in ("top", "trending") else "top", "genre": genre, "limit": min(limit, 50)})
    return norm([x.get("track") for x in (d.get("collection") or [])])


async def artist(uid):
    u = await _get("/users/%s" % uid)
    try:
        d = await _get("/users/%s/tracks" % uid, {"limit": 50})
        tracks = norm(d.get("collection"))
    except Exception as e:
        log.warning("sc artist tracks: %s", e)
        tracks = []
    try:
        d = await _get("/users/%s/toptracks" % uid, {"limit": 10})
        top = norm(d.get("collection"))
    except Exception:
        top = []
    sub = []
    if u.get("followers_count"):
        sub.append("%s подписчиков" % f"{int(u['followers_count']):,}".replace(",", " "))
    return {"artist": {"id": "s" + str(uid), "name": u.get("username") or "", "img": _img(u.get("avatar_url"), "t500x500"),
                       "sub": " · ".join(sub), "genres": []},
            "top": (top or tracks)[:10], "tracks": tracks or top, "similar": [], "sim_artists": []}


_resolved: dict = {}                 # tid -> (когда, ответ): чтобы не спрашивать SoundCloud дважды на один запуск


async def _transcoding(tid, report=None):
    """-> (протокол, mime, временный адрес) первого ОТВЕЧАЮЩЕГО потока; ('', '', '') — нет ни одного.
    report — список, куда пишется результат по каждому варианту (для /music/diag)."""
    hit = _resolved.get(tid)
    if report is None and hit and time.monotonic() - hit[0] < 120:
        return hit[1]
    t = await _get("/tracks/%s" % tid)
    params = {}
    if t.get("track_authorization"):
        params["track_authorization"] = t["track_authorization"]
    for tc in _candidates(t):
        proto, label = tc["format"]["protocol"], "%s %s" % (tc["format"]["protocol"], tc.get("preset") or "")
        try:
            u = (await _get("", dict(params), full=tc["url"])).get("url") or ""
        except RuntimeError as e:               # этот вариант SoundCloud не отдаёт (404) — пробуем следующий
            if report is not None:
                report.append("%s: %s" % (label, e))
            continue
        if u.startswith("https://"):
            if report is not None:
                report.append(label + ": отвечает")
            res = proto, tc["format"].get("mime_type") or "", u
            _resolved[tid] = (time.monotonic(), res)
            while len(_resolved) > 200:
                _resolved.pop(next(iter(_resolved)))
            return res
    return "", "", ""


async def stream_url(tid):
    """«sc:ID» — файл отдаёт наш сервер (audio), '' — играть нечего.
    Прямую ссылку слушателю не даём: там, где SoundCloud заблокирован, она не откроется."""
    proto, _, _u = await _transcoding(tid)
    return "sc:%s" % tid if proto in ("progressive", "hls") else ""


def _parts(text, base):
    """Адреса кусочков HLS по порядку (заголовок fMP4 — первым). Зашифрованное не берём."""
    out = []
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("#EXT-X-KEY") and "METHOD=NONE" not in line:
            raise RuntimeError("soundcloud: трек защищён")
        if line.startswith("#EXT-X-MAP"):
            m = re.search(r'URI="([^"]+)"', line)
            if m:
                out.append(urljoin(base, m.group(1)))
        elif line and not line.startswith("#"):
            out.append(urljoin(base, line))
    return out


FILES_MAX = 64 * 1024 * 1024         # сколько памяти отдаём под кэш треков
TRACK_MAX = 40 * 1024 * 1024         # длиннее не берём (часовые миксы)
_jobs: dict = {}                     # tid -> _Job: идущие и готовые скачивания


class _Job:
    """Скачивание трека, за которым можно следить по ходу: куски появляются в chunks по порядку."""
    def __init__(self):
        self.chunks, self.size, self.done, self.error = [], 0, False, None
        self.ev = asyncio.Event()

    def _wake(self):
        ev, self.ev = self.ev, asyncio.Event()
        ev.set()

    def add(self, data):
        self.size += len(data)
        if self.size > TRACK_MAX:
            raise RuntimeError("soundcloud: трек слишком длинный")
        self.chunks.append(data)
        self._wake()

    async def follow(self):
        i = 0
        while True:
            if i < len(self.chunks):
                yield self.chunks[i]
                i += 1
            elif self.done:
                if self.error:
                    raise self.error
                return
            else:
                await self.ev.wait()


async def _fill(tid, job):
    try:
        proto, _mime, url = await _transcoding(tid)
        if proto not in ("progressive", "hls"):
            raise RuntimeError("soundcloud: нет потока")
        async with _ses() as s:
            async def get(u):
                async with s.get(u, proxy=_proxy()) as r:
                    if r.status != 200:
                        raise RuntimeError("soundcloud stream %s" % r.status)
                    return await r.read()
            if proto == "progressive":
                async with s.get(url, proxy=_proxy()) as r:
                    if r.status != 200:
                        raise RuntimeError("soundcloud stream %s" % r.status)
                    async for piece in r.content.iter_chunked(64 * 1024):
                        job.add(piece)
            else:
                urls = _parts((await get(url)).decode("utf-8", "replace"), url)
                if not urls:
                    raise RuntimeError("soundcloud: пустой плейлист")
                gate = asyncio.Semaphore(8)

                async def part(u):
                    async with gate:
                        return await get(u)
                tasks = [asyncio.ensure_future(part(u)) for u in urls]
                try:
                    for task in tasks:          # отдаём по порядку, как только готов очередной
                        job.add(await task)
                finally:
                    for task in tasks:
                        task.cancel()
        if not job.size:
            raise RuntimeError("soundcloud: пустой файл")
    except BaseException as e:
        job.error = e if isinstance(e, Exception) else RuntimeError("soundcloud: прервано")
        _resolved.pop(tid, None)
        if _jobs.get(tid) is job:
            del _jobs[tid]
        log.warning("sc download %s failed: %s", tid, type(e).__name__)
    finally:
        job.done = True
        job._wake()
    while len(_jobs) > 1 and sum(j.size for j in _jobs.values() if j.done) > FILES_MAX:
        _jobs.pop(next(k for k, j in _jobs.items() if j.done))


def start(tid) -> "_Job":
    job = _jobs.get(tid)
    if job is None:
        job = _jobs[tid] = _Job()
        job.task = asyncio.ensure_future(_fill(tid, job))
    return job


def kind(head: bytes) -> str:
    """Тип звука по первым байтам: mime плейлиста бывает неточным."""
    if head[4:8] in (b"ftyp", b"styp"):
        return "audio/mp4"
    return "audio/aac" if head[:2] in (b"\xff\xf1", b"\xff\xf9") else "audio/mpeg"


async def audio(tid):
    """-> (байты, mime) целого трека."""
    job = start(tid)
    data = b"".join([c async for c in job.follow()])
    return data, kind(data)
