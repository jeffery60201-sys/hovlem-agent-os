# SPDX-License-Identifier: MIT
from pathlib import Path
from contextlib import redirect_stdout
import io
import tempfile
import unittest
import wave

from real_speech import SCRIPTS, add_noise, check_quality, score


class SpeechQualityTests(unittest.TestCase):
    def setUp(self):
        self.samples = {f"{lang}-{variant}": phrase for lang, (_, phrase, _) in SCRIPTS.items()
                        for variant in ("clean", "noise")}
        self.browser = {"en-clean": "The factory confirms shipment of 500 lamps on January 15th. Ask David.",
                        "zh-clean": "工厂確認1月15日出貨\n以共5百件\n請小王建查包裝"}

    def check(self, samples, browser=False):
        with redirect_stdout(io.StringIO()):
            return check_quality(samples, browser=browser)

    def test_summary_warns_on_missed_quantity_without_transcript(self):
        self.samples["zh-noise"] = "工厂确认1月15号出货 一共1百件请小王检查包装"
        with tempfile.TemporaryDirectory() as d, redirect_stdout(io.StringIO()) as output:
            report = Path(d) / "summary.md"
            check_quality(self.samples, report=report)
            summary = report.read_text(encoding="utf-8")
            self.assertIn("| zh-noise | qty |", summary)
            self.assertNotIn("小王", summary)
            self.assertIn("zh-noise missed qty", output.getvalue())

    def test_known_sku_error_is_counted(self):
        self.samples["mixed-clean"] = "請檢查 0對12號的燈，1月16日重新檢查500件"
        result = self.check(self.samples)
        self.assertEqual(result["matched"], 23)
        self.assertEqual(result["by_language"], {"en": 8, "zh": 8, "mixed": 7})
        self.assertEqual(self.check(self.browser, browser=True)["matched"], 8)

    def test_clean_critical_error_always_fails(self):
        for samples, key, wrong in ((self.samples, "mixed-clean", "检查 LT12 一月十五日五百件"),
                                    (self.browser, "en-clean", "David ships 1,500 lamps on January 15th"),
                                    (self.browser, "zh-clean", "小王確認11月15日出貨五百件"),
                                    (self.browser, "en-clean", "David ships five hundred and twenty on Jan 15")):
            with self.subTest(key=key), self.assertRaisesRegex(SystemExit, "quantity and date"):
                self.check({**samples, key: wrong}, browser=samples is self.browser)

    def test_tolerates_one_noisy_miss_but_not_two_for_same_field(self):
        self.samples["en-noise"] = "David ships 500 lamps"
        self.assertEqual(self.check(self.samples)["critical"], {"qty": 6, "date": 5})
        self.samples["zh-noise"] = "小王出貨五百件"
        with self.assertRaisesRegex(SystemExit, "date requires 5/6"):
            self.check(self.samples)

    def test_overall_minimum(self):
        self.samples["en-noise"] = "January 15th, 500 lamps"
        self.samples["zh-noise"] = "小王 1月15日 五百件"
        self.assertEqual(self.check(self.samples)["matched"], 21)
        self.samples["mixed-clean"] = "請檢查 1月16日 五百件"
        with self.assertRaisesRegex(SystemExit, "CPU requires 21/24"):
            self.check(self.samples)

    def test_per_language_minimum(self):
        self.samples["en-noise"] = "500 lamps"
        with self.assertRaisesRegex(SystemExit, "en requires 6/8"):
            self.check(self.samples)

    def test_missing_or_unusable_output(self):
        for bad in ("", "Wrong language", "出貨 " * 10 + "1月15日 五百件 小王"):
            with self.subTest(bad=bad), self.assertRaisesRegex(SystemExit, "invalid transcript"):
                self.check({**self.browser, "zh-clean": bad}, browser=True)
        del self.samples["en-noise"]
        with self.assertRaisesRegex(SystemExit, "Incomplete"):
            self.check(self.samples)


class SyntheticSpeechTests(unittest.TestCase):
    def test_no_credit_for_blank(self):
        for _, _, fields in SCRIPTS.values():
            self.assertFalse(any(score("", fields).values()))

    def test_literal_variants(self):
        self.assertTrue(all(score("David ships 500 on January 15th.", SCRIPTS["en"][2]).values()))
        self.assertTrue(all(score("小王確認1月15日出貨五百件", SCRIPTS["zh"][2]).values()))
        self.assertFalse(score("5000", SCRIPTS["zh"][2])["qty"])
        self.assertFalse(score("1500", SCRIPTS["zh"][2])["qty"])
        self.assertFalse(score("五百萬", SCRIPTS["zh"][2])["qty"])
        self.assertFalse(score("11月15", SCRIPTS["zh"][2])["date"])
        self.assertTrue(score("檢查 0 對", SCRIPTS["mixed"][2])["action"])
        self.assertTrue(score("L T-12", SCRIPTS["mixed"][2])["sku"])

    def test_noise_reproducible(self):
        with tempfile.TemporaryDirectory() as td:
            src, a, b = [Path(td) / name for name in ("src.wav", "a.wav", "b.wav")]
            with wave.open(str(src), "wb") as wf:
                wf.setparams((1, 2, 16000, 0, "NONE", ""))
                wf.writeframes(b"\x50\x08\xa0\xf7" * 200)
            add_noise(src, a)
            add_noise(src, b)
            self.assertEqual(a.read_bytes(), b.read_bytes())
            self.assertNotEqual(a.read_bytes(), src.read_bytes())
