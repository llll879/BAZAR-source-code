# -*- coding: utf-8 -*-
"""Подборки BAZAR WAVE (k=mix): выбор станции «Моей волны», слияние источников, отсев мусора запасного поиска.
forum.py здесь не импортируется (нужны aiogram/БД) — вырезаем чистые функции из исходника.
Запуск: python -m unittest discover -s tests -v"""
import difflib
import os
import re
import unittest

SRC = open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "forum.py"), encoding="utf-8").read()
ns = {"re": re, "difflib": difflib}
exec(SRC[SRC.index("def _nn(s):"):SRC.index("def _variants(q):")], ns)
exec(SRC[SRC.index("def _title_like("):SRC.index("async def _ym_resolve_pick")], ns)
exec(SRC[SRC.index("_RT_GENRE = ["):SRC.index("_rt_cat = {")], ns)
exec(SRC[SRC.index("def _mix_merge("):SRC.index("async def _ym_mix(")], ns)


def tr(i, a, t="Песня"):
    return {"id": "y%d" % i, "ai": "y%s" % a, "a": "Артист %s" % a, "t": t + str(i), "img": "", "d": 200, "u": ""}


class Pick(unittest.TestCase):
    def test_genres(self):
        self.assertEqual(ns["_rt_pick"]("русский рэп")[0], "genre:rusrap")
        self.assertEqual(ns["_rt_pick"]("русский рок классика")[0], "genre:rusrock")
        self.assertEqual(ns["_rt_pick"]("русский r&b")[0], "genre:rnb")
        self.assertEqual(ns["_rt_pick"]("русский метал")[0], "genre:metal")

    def test_genre_beats_mood(self):
        self.assertEqual(ns["_rt_pick"]("грустный русский рок")[0], "genre:rusrock")

    def test_mood_activity_epoch(self):
        self.assertEqual(ns["_rt_pick"]("грустные русские песни")[0], "mood:sad")
        self.assertEqual(ns["_rt_pick"]("песни для тренировки")[0], "activity:workout")
        self.assertEqual(ns["_rt_pick"]("русский рок 80-х")[0], "genre:rusrock")
        self.assertEqual(ns["_rt_pick"]("хиты 90-х")[0], "epoch:nineties")

    def test_word_boundaries(self):
        self.assertEqual(ns["_rt_pick"]("песни про урок жизни"), [])        # «урок» — не рок
        self.assertNotIn("genre:rusestrada", ns["_rt_pick"]("популярные песни"))

    def test_unknown(self):
        self.assertEqual(ns["_rt_pick"]("что-то совсем другое"), [])


class Merge(unittest.TestCase):
    def test_interleave_and_artist_cap(self):
        ai = [tr(1, 1), tr(2, 1), tr(3, 1), tr(4, 2)]
        rt = [tr(10, 5), tr(11, 6)]
        out = ns["_mix_merge"](ai, rt, 10, "русский рэп")
        ids = [t["id"] for t in out]
        self.assertEqual(ids[:4], ["y1", "y10", "y2", "y11"])
        self.assertNotIn("y3", ids)                                        # третья песня того же исполнителя
        self.assertIn("y4", ids)

    def test_dedupe_and_limit(self):
        out = ns["_mix_merge"]([tr(1, 1), tr(2, 2)], [tr(1, 1), tr(3, 3)], 3, "x")
        self.assertEqual(len({t["id"] for t in out}), len(out))
        self.assertEqual(len(out), 3)

    def test_only_one_source(self):
        self.assertEqual(len(ns["_mix_merge"]([], [tr(i, i) for i in range(5)], 20, "x")), 5)
        self.assertEqual(len(ns["_mix_merge"]([tr(i, i) for i in range(5)], [], 20, "x")), 5)

    def test_russian_prefers_cyrillic(self):
        lat = [dict(tr(i, i), a="Foo %d" % i, t="Song %d" % i) for i in range(10)]
        cyr = [tr(100 + i, 100 + i) for i in range(9)]
        out = ns["_mix_merge"](lat + cyr, [], 30, "русский поп")
        self.assertEqual(len(out), 9)


class Clean(unittest.TestCase):
    def test_drops_theme_titles(self):
        got = ns["_mix_clean_search"]([dict(tr(1, 1), t="Русский рэп"), dict(tr(2, 2), t="Домой")], "русский рэп")
        self.assertEqual([t["id"] for t in got], ["y2"])


if __name__ == "__main__":
    unittest.main()
