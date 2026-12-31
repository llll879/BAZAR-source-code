"""Яндекс Музыка (неофициальный API). Нужен YANDEX_MUSIC_TOKEN; без него отключена.
YM_PROXY=http://логин:пароль@адрес:порт — прокси для запросов к Яндексу."""
import hashlib, os, re
import aiohttp

API = "https://api.music.yandex.net"

async def _get(url, params=None, js=True):
    h = {"Authorization": "OAuth " + os.getenv("YANDEX_MUSIC_TOKEN", "")}
    async with aiohttp.ClientSession(headers=h, timeout=aiohttp.ClientTimeout(total=8)) as s:
        async with s.get(url, params=params, proxy=os.getenv("YM_PROXY", "").strip() or None) as r:
            r.raise_for_status()
            return (await r.json())["result"] if js else await r.text()

async def search_tracks(q, limit=30):
    if not os.getenv("YANDEX_MUSIC_TOKEN"):
        return []
    res = await _get(API + "/search", {"text": q, "type": "track", "page": 0})
    out = []
    for t in ((res.get("tracks") or {}).get("results") or [])[:limit]:
        if not t.get("available", True):
            continue
        cv = t.get("coverUri") or ""
        out.append({"id": "y%s" % t["id"], "ai": "", "ax": [], "t": t.get("title", "")[:200],
                    "a": ", ".join(a["name"] for a in t.get("artists", []))[:200],
                    "img": "https://" + cv.replace("%%", "400x400") if cv else "",
                    "d": t.get("durationMs", 0) // 1000, "u": ""})
    return out

async def stream_url(tid):
    info = await _get(API + "/tracks/%s/download-info" % tid)
    best = max((i for i in info if i["codec"] == "mp3"), key=lambda i: i["bitrateInKbps"])
    x = await _get(best["downloadInfoUrl"], js=False)
    v = {k: re.search("<%s>(.*?)</%s>" % (k, k), x).group(1) for k in ("host", "path", "ts", "s")}
    sign = hashlib.md5(("XGRlBW9FXlekgbPrRHuSiA" + v["path"][1:] + v["s"]).encode()).hexdigest()
    return "https://%s/get-mp3/%s/%s%s" % (v["host"], sign, v["ts"], v["path"])
