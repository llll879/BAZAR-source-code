"""Яндекс Музыка (неофициальный API): поиск, чарты, подборки из плейлистов, тексты.
Нужен YANDEX_MUSIC_TOKEN; YM_PROXY=http://логин:пароль@адрес:порт — прокси для запросов."""
import asyncio, base64, hashlib, hmac, os, random, re, time
import aiohttp

API = "https://api.music.yandex.net"
_JUNK = re.compile(r"remix|ремикс|минус|karaoke|караоке version|instrumental|slowed|sped ?up|speed ?up|nightcore|\b8d\b|cover|кавер|mashup", re.I)

async def _get(url, params=None, js=True, auth=True):
    h = {"X-Yandex-Music-Client": "YandexMusicAndroid/24023621"}
    if auth:
        h["Authorization"] = "OAuth " + os.getenv("YANDEX_MUSIC_TOKEN", "")
    async with aiohttp.ClientSession(headers=h, timeout=aiohttp.ClientTimeout(total=8)) as s:
        async with s.get(url, params=params, proxy=os.getenv("YM_PROXY", "").strip() or None) as r:
            r.raise_for_status()
            return (await r.json())["result"] if js else await r.text()

def _norm(t):
    cv = t.get("coverUri") or ""
    return {"id": "y%s" % t["id"], "ai": "", "ax": [], "t": (t.get("title") or "")[:200],
            "a": ", ".join(a["name"] for a in t.get("artists", []))[:200],
            "img": "https://" + cv.replace("%%", "400x400") if cv else "",
            "d": (t.get("durationMs") or 0) // 1000, "u": ""}

def _clean_list(raw, limit, per_artist=2):
    out, seen, cnt = [], set(), {}
    for t in raw:
        if not t or not t.get("available", True):
            continue
        n = _norm(t)
        who, name = n["a"].split(",")[0].lower(), re.sub(r"\W+", "", n["t"].lower())
        if _JUNK.search(n["t"] + " " + (t.get("version") or "")) or not 90 <= n["d"] <= 480:
            continue
        if (who, name) in seen or cnt.get(who, 0) >= per_artist:
            continue
        seen.add((who, name))
        cnt[who] = cnt.get(who, 0) + 1
        out.append(n)
    return out[:limit]

async def search_tracks(q, limit=30):
    if not os.getenv("YANDEX_MUSIC_TOKEN"):
        return []
    res = await _get(API + "/search", {"text": q, "type": "track", "page": 0})
    raw = (res.get("tracks") or {}).get("results") or []
    return [_norm(t) for t in raw if t.get("available", True)][:limit]

async def chart(region, limit):
    res = await _get(API + "/landing3/chart/" + region)
    return _clean_list([x.get("track") for x in res["chart"]["tracks"]], limit, 3)

async def mix(q, limit):
    """Подборка из самых популярных плейлистов по запросу, а не из песен с таким названием."""
    res = await _get(API + "/search", {"text": q, "type": "playlist", "page": 0})
    pls = [p for p in (res.get("playlists") or {}).get("results") or [] if p.get("trackCount", 0) >= 15]
    pls = sorted(pls[:10], key=lambda p: -(p.get("likesCount") or 0))[:4]
    got = await asyncio.gather(*[_get(API + "/users/%s/playlists/%s" % (p.get("uid") or p["owner"]["uid"], p["kind"]))
                                 for p in pls], return_exceptions=True)
    raw = [x.get("track") for g in got if isinstance(g, dict) for x in (g.get("tracks") or [])[:80]]
    random.shuffle(raw)
    return _clean_list(raw, limit)

def split(artist, title):
    """Чистим названия с SoundCloud: «Артист - Песня (prod. X) [Official]»."""
    title = re.sub(r"[\(\[].*?[\)\]]|\b(prod\.?|feat\.?|ft\.)\s.*$|official.*$|премьера.*$", "", title, flags=re.I)
    m = re.split(r"\s+[-–—]\s+", title.strip(), maxsplit=1)
    if len(m) == 2:
        artist, title = m
    return re.split(r",|&| feat| ft\.", artist)[0].strip(), title.strip(" -–—|\"«»")

def _words(s):
    return set(re.findall(r"\w+", s.lower().replace("ё", "е")))

async def lyrics(artist, title, dur, tid):
    if not os.getenv("YANDEX_MUSIC_TOKEN"):
        return None
    ids = [tid[1:]] if tid.startswith("y") else []
    if not ids:
        found = [t for t in await search_tracks(artist + " " + title, 10) if _words(title) <= _words(t["t"])]
        found = [t for t in found if _words(artist) & _words(t["a"])] or [t for t in found if dur and abs(t["d"] - dur) <= 3]
        found.sort(key=lambda t: abs(t["d"] - dur) if dur else 0)
        ids = [t["id"][1:] for t in found[:3]]
        same = bool(found) and (not dur or abs(found[0]["d"] - dur) <= 6)
    else:
        same = True
    plain = None
    for i in ids:
        if same:      # таймкоды годятся только от той же версии песни
            try:
                ts = int(time.time())
                sign = base64.b64encode(hmac.new(b"p93jhgh689SBReK6ghtw62", ("%s%d" % (i, ts)).encode(), hashlib.sha256).digest()).decode()
                r = await _get(API + "/tracks/%s/lyrics" % i, {"format": "LRC", "timeStamp": ts, "sign": sign})
                lrc = await _get(r["downloadUrl"], js=False, auth=False)
                sync = [[int(m) * 60 + float(s), x.strip()] for m, s, x in re.findall(r"\[(\d+):(\d+(?:\.\d+)?)\](.*)", lrc)]
                if sync:
                    return {"sync": sync, "plain": "\n".join(x for _, x in sync), "src": "Яндекс Музыка"}
            except Exception:
                pass
        try:
            sup = await _get(API + "/tracks/%s/supplement" % i)
            text = (sup.get("lyrics") or {}).get("fullLyrics")
            if text:
                plain = {"sync": [], "plain": text, "src": "Яндекс Музыка"}
                break
        except Exception:
            pass
    return plain

async def stream_url(tid):
    info = await _get(API + "/tracks/%s/download-info" % tid)
    best = max((i for i in info if i["codec"] == "mp3"), key=lambda i: i["bitrateInKbps"])
    x = await _get(best["downloadInfoUrl"], js=False)
    v = {k: re.search("<%s>(.*?)</%s>" % (k, k), x).group(1) for k in ("host", "path", "ts", "s")}
    sign = hashlib.md5(("XGRlBW9FXlekgbPrRHuSiA" + v["path"][1:] + v["s"]).encode()).hexdigest()
    return "https://%s/get-mp3/%s/%s%s" % (v["host"], sign, v["ts"], v["path"])
