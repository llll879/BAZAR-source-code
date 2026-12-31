#!/usr/bin/env python3
"""Собирает forum.html из forum.src.html: подставляет спрайты из forum_assets/ как data-URI.

Запуск из корня проекта:  python tools/build_forum.py
Правьте forum.src.html (вёрстка/стили), JS в tools/**/*.yopta (весь клиентский код написан на YoptaScript,
главный скрипт — tools/core/app.yopta) или картинки в forum_assets/ — затем собираете заново.
.yopta на лету транспилируется в обычный JS (tools/yopta.py), в forum.html попадает чистый JS.
"""
import base64, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from yopta import to_js

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "forum.src.html")
OUT = os.path.join(ROOT, "forum.html")
ASSETS = os.path.join(ROOT, "forum_assets")


def data_uri(name):
    for ext, mime in (("jpg", "image/jpeg"), ("png", "image/png"), ("webp", "image/webp")):
        p = os.path.join(ASSETS, f"{name}.{ext}")
        if os.path.exists(p):
            with open(p, "rb") as f:
                return f"data:{mime};base64," + base64.b64encode(f.read()).decode()
    sys.exit(f"нет картинки {name} в {ASSETS}")


with open(SRC, encoding="utf-8") as f:
    html = f.read()


INC = re.compile(r"\{\{inc:([\w./-]+)\}\}")


def include(m):
    """{{inc:путь}} — вставляет файл из tools/. *.yopta сначала переводится в JS, и в нём тоже работают {{inc:…}}."""
    path = m.group(1)
    with open(os.path.join(ROOT, "tools", path), encoding="utf-8") as f:
        text = f.read()
    if path.endswith(".yopta"):
        text = INC.sub(include, to_js(text))
    return text.strip()


html = INC.sub(include, html)
# картинки — после include, чтобы {{img:…}} работали и внутри подключаемых файлов (например, tools/chatstyle)
html = re.sub(r"\{\{img:([\w-]+)\}\}", lambda m: data_uri(m.group(1)), html)
# светлые правки действуют и в светлой «ностальгии»
html = html.replace("[data-theme=light]", ":is([data-theme=light],[data-theme=nost])")
with open(OUT, "w", encoding="utf-8") as f:
    f.write(html)
print(f"OK: {OUT} ({os.path.getsize(OUT) // 1024} КБ)")
