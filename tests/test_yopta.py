# -*- coding: utf-8 -*-
"""YoptaScript-транспайлер (tools/yopta.py) и клиентская сборка из .yopta.
node нужен только для одного теста — без него он пропускается. Запуск: python -m unittest discover -s tests -v"""
import glob
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import yopta as Y  # noqa: E402


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


class Translator(unittest.TestCase):
    def rt(self, js):
        out = Y.to_yopta(js)
        self.assertTrue(Y.same_code(js, Y.to_js(out)), out)
        return out

    def test_keywords_builtins_and_operators(self):
        out = self.rt("const a = [1,2]; if (a.length >= 2 && !a[0]) { console.log(a) }")
        for w in ("ясенХуй", "писькомер", "красноглазое", "чмо", "вилкойвглаз", "поцик", "ичо", "чобля", "жЫ", "есть", "нах"):
            self.assertIn(w, out)

    def test_strings_comments_regex_untouched(self):
        js = "const s = \"есть типа\"; // return length\n/* if (x) */ const t = 'a = b', r = /a=b|length/g;"
        out = self.rt(js)
        for keep in ('"есть типа"', "'a = b'", "// return length", "/* if (x) */", "/a=b|length/g"):
            self.assertIn(keep, out)

    def test_template_literals_nested(self):
        js = "const h = `итого ${a.map(v => v*2).join(',')} и ${ {k:1}.k } ${`вл ${a.n}`}`;"
        out = self.rt(js)
        self.assertIn("засратьВсё", out)            # код внутри ${…} переводится
        self.assertIn("итого ", out)                 # текст шаблона — нет
        self.assertEqual(out.count("${"), js.count("${"))

    def test_division_is_not_regex(self):
        out = self.rt("const d = (a + b) / 2 / c; const e = x[0] / 255; if (ok) /x/.test(s)")
        self.assertIn("/ 2 /", out)

    def test_compound_operators_stay_js(self):
        out = self.rt("x += 1; f = y => y; if (a !== b && c != d) {}")
        for op in ("+=", "=>", "!==", "!="):
            self.assertIn(op, out)

    def test_build_placeholders_pass_through(self):
        out = Y.to_yopta("{{inc:music/music.js}}\nconst u = '{{img:logo}}';")
        self.assertIn("{{inc:music/music.yopta}}", out)
        self.assertIn("'{{img:logo}}'", out)
        self.assertIn("{{inc:music/music.yopta}}", Y.to_js(out))

    def test_hand_written_yopta(self):
        js = Y.to_js("участковый x сука 5 нах вилкойвглаз(x поцик 5)ксива.малява(x) нах")
        self.assertTrue(Y.same_code(js, "let x = 5; if (x >= 5) document.write(x);"))

    def test_dictionary_is_consistent(self):
        for j, y in Y.FWD.items():
            self.assertEqual(Y.REV[y], j)
        self.assertFalse(set(Y.SYM_REV) & set(Y.REV))


class Project(unittest.TestCase):
    YOPTA = sorted(glob.glob(os.path.join(ROOT, "tools", "**", "*.yopta"), recursive=True))

    def test_no_plain_js_left_in_tools(self):
        self.assertEqual(glob.glob(os.path.join(ROOT, "tools", "**", "*.js"), recursive=True), [])

    def test_all_includes_exist(self):
        for p in ["forum.src.html"] + [os.path.relpath(f, ROOT) for f in self.YOPTA]:
            for m in re.finditer(r"\{\{inc:([\w./-]+)\}\}", read(p)):
                self.assertTrue(os.path.isfile(os.path.join(ROOT, "tools", m.group(1))), "%s -> %s" % (p, m.group(1)))

    def test_yopta_files_are_stable(self):
        self.assertGreater(len(self.YOPTA), 25)
        for f in self.YOPTA:
            js = Y.to_js(read(os.path.relpath(f, ROOT)))
            self.assertTrue(Y.same_code(js, Y.to_js(Y.to_yopta(js))), f)

    @unittest.skipUnless(shutil.which("node"), "нужен node")
    def test_compiled_scripts_are_valid_js(self):
        with tempfile.TemporaryDirectory() as d:
            for i, f in enumerate(self.YOPTA):
                js = re.sub(r"\{\{inc:[\w./-]+\}\}", "", Y.to_js(read(os.path.relpath(f, ROOT))))
                p = os.path.join(d, "%d.js" % i)
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(js)
                r = subprocess.run(["node", "--check", p], capture_output=True, text=True)
                self.assertEqual(r.returncode, 0, "%s: %s" % (f, r.stderr[:300]))

    def test_built_forum_html(self):
        html = read("forum.html")
        self.assertNotIn("{{inc:", html)
        self.assertNotIn("{{img:", html)
        self.assertIn("https://github.com/llll879/BAZAR-source-code", html)       # Настройки → «Исходный код»
        self.assertNotIn("ясенХуй", html)                                          # в собранном файле — чистый JS

    def test_voice_and_circle_ui_is_built(self):
        """Кружок на весь экран, перемотка по кромке, мини-панель голосового (tools/voice/kvx.*) и стеклянные элементы подключены."""
        html = read("forum.html")
        for marker in ("window.KVX = KVX", "KVX.knDown", "KVX.sync()", "KV.leave()", ".kz-bg{", ".vb-r{", "LIQUID GLASS"):
            self.assertIn(marker, html, marker)
        self.assertNotIn("KV.stop() ;\n  const X = chatX", html)                    # выход/вход в чат больше не гасит голосовое


if __name__ == "__main__":
    unittest.main()
