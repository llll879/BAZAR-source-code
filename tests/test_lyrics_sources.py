# -*- coding: utf-8 -*-
"""Доп. источники текстов (Genius и др.): разбор страницы и выбор песни из поиска. forum.py не импортируется — вырезаем чистые функции.
Запуск: python -m unittest discover -s tests -v"""
import difflib
import html as _html
import os
import re
import unittest

SRC = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "forum.py"), encoding="utf-8").read()
ns = {"re": re, "difflib": difflib, "_html": _html}
exec(SRC[SRC.index("_RU2EN = dict"):SRC.index("def _variants(q):")], ns)
exec(SRC[SRC.index("def _match(name"):SRC.index("def _ym_art(")], ns)
exec(SRC[SRC.index("def _title_like("):SRC.index("async def _ym_resolve_pick")], ns)
exec(SRC[SRC.index("def _plain_clean("):SRC.index("async def _lrclib")], ns)
exec(SRC[SRC.index("def _first_artist("):SRC.index("async def _ly_get")], ns)


class Pick(unittest.TestCase):
    R = [{"title": "Домой (Russian Translation)", "path": "/Genius-russian-translations-domoj-lyrics", "primary_artist": {"name": "Genius Russian Translations"}},
         {"title": "Домой", "path": "/Zivert-domoj-lyrics", "primary_artist": {"name": "Zivert"}, "lyrics_state": "complete"},
         {"title": "Домой", "path": "/Other-domoj-lyrics", "primary_artist": {"name": "Другой"}}]

    def test_skips_translations_and_other_artists(self):
        self.assertEqual(ns["_genius_pick"](self.R, "Домой", "Zivert"), "/Zivert-domoj-lyrics")

    def test_translit_artist(self):
        self.assertEqual(ns["_genius_pick"](self.R, "Домой (feat. X)", "Zivert, X"), "/Zivert-domoj-lyrics")

    def test_none(self):
        self.assertIsNone(ns["_genius_pick"](self.R, "Совсем другая", "Zivert"))
        self.assertIsNone(ns["_genius_pick"]([], "a", "b"))


class Extract(unittest.TestCase):
    def test_page(self):
        page = ('<div class="x"><div data-lyrics-container="true" class="Lyrics__Container">[Куплет 1]<br/>Первая строка<br/>'
                '<a href="/1"><span>Вторая &amp; строка</span></a><div>вложенный</div><br/>Третья</div>'
                '<div class="ad">реклама</div><div data-lyrics-container="true">[Припев]<br/>Хор хор хор</div>123Embed</div>')
        t = ns["_genius_extract"](page)
        self.assertIn("Первая строка\nВторая & строка", t)
        self.assertIn("[Припев]\nХор хор хор", t)
        self.assertNotIn("реклама", t)
        self.assertFalse(t.endswith("Embed"))

    def test_empty(self):
        self.assertEqual(ns["_genius_extract"]("<html></html>"), "")
        self.assertEqual(ns["_genius_extract"](None), "")


if __name__ == "__main__":
    unittest.main()
