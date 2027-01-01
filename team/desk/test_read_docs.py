# SPDX-License-Identifier: MIT
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from openpyxl import Workbook
from reportlab.pdfgen.canvas import Canvas

from read_docs import MAX_BYTES, read_docs

PO = dict(type="PO", id="PO-201", po="PO-201", sku="LT-12", revision="B",
          quantity=1200, unitCents=875, currency="USD", terms="FOB Yantian")
PI = dict(PO, type="PI", id="PI-201")
PL = dict(type="PL", id="PL-A-201", po="PO-201", sku="LT-12", revision="B",
          quantity=688, batch="A")
PL_B = dict(PL, id="PL-B-201", quantity=512, batch="B")
SCRIPT = Path(__file__).with_name("read_docs.py")


def lines(doc):
    return [f"{k}: {v}" for k, v in doc.items()]


class ImportTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.txt = self.folder / "fictional-private-name.txt"
        self.xlsx = self.folder / "forms.xlsx"
        self.pdf = self.folder / "form.pdf"
        self.csv = self.folder / "form.csv"

    def workbook(self, *docs):
        book = Workbook()
        book.remove(book.active)
        for doc in docs:
            sheet = book.create_sheet()
            sheet.append(["Field", "Value"])
            for key, value in doc.items():
                sheet.append([key, value])
        book.save(self.xlsx)
        book.close()

    def run_cli(self, *paths):
        return subprocess.run([sys.executable, "-B", SCRIPT, *paths], capture_output=True)

    def test_all_formats_and_order(self):
        self.workbook(PO, PI)
        canvas = Canvas(str(self.pdf))
        for index, line in enumerate(lines(PL)):
            canvas.drawString(72, 720 - index * 20, line)
        canvas.save()
        self.csv.write_text("Field,Value\n" + "".join(
            f"{k},{v}\n" for k, v in PL_B.items()), encoding="utf-8-sig")
        extra = dict(PO, id="PO-202", po="PO-202", terms="FOB Kaohsiung")
        self.txt.write_text("\n".join(lines(extra)), encoding="utf-8-sig")
        result = self.run_cli(self.xlsx, self.pdf, self.csv, self.txt)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stderr, b"")
        self.assertEqual(json.loads(result.stdout), [PO, PI, PL, PL_B, extra])

    def test_reject_nonliteral_cells(self):
        for value in ("=1+1", "#REF!", True, 1.5, None):
            with self.subTest(value=value), self.assertRaises(ValueError):
                self.workbook(dict(PO, quantity=value))
                read_docs([self.xlsx])

    def test_incomplete_or_invalid(self):
        for doc in (dict(PO, po="PO-202"), dict(PI, unitCents="8.75"),
                    dict(PO, quantity="0"), dict(PO, quantity="10000001"),
                    dict(PI, unitCents=100001), dict(PO, terms="x" * 65),
                    dict(PO, terms="FOB: Yantian"),
                    dict(PI, currency="usd"), dict(PL, batch="C"), dict(PL, unitCents=875),
                    dict(PL, sku=""), dict(PO, terms="=NOW()"), dict(PO, other=1)):
            with self.subTest(doc=doc), self.assertRaises(ValueError):
                self.txt.write_text("\n".join(lines(doc)))
                read_docs([self.txt])
        for text in ("", "type: PI", "missing separator", "\n".join(lines(PO) + ["sku: LT-12"])):
            self.txt.write_text(text)
            with self.assertRaises(ValueError):
                read_docs([self.txt])

    def test_invalid_table(self):
        for header in ("Field,Value,Extra", "Field,value", "sku,LT-12", "Field,Value\nfoo,x,y"):
            self.csv.write_text(header + "\n" + "".join(f"{k},{v}\n" for k, v in PO.items()))
            with self.assertRaises(ValueError):
                read_docs([self.csv])

    def test_duplicate_or_invalid_later_file_is_atomic(self):
        self.workbook(PO, PI, PL)
        for text in ("\n".join(lines(PI)), "\n".join(lines(dict(PL, id="PL-a-201"))), "bad line"):
            self.txt.write_text(text)
            result = self.run_cli(self.xlsx, self.txt)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(result.stdout, b"")
            self.assertIn(b"Import rejected", result.stderr)
            self.assertNotIn(self.txt.name.encode(), result.stderr)
            self.assertNotIn(b"Traceback", result.stderr)

    def test_limits_and_formats(self):
        self.txt.write_bytes(b"x" * (MAX_BYTES + 1))
        self.pdf.write_bytes(b"not a PDF")
        self.xlsx.write_bytes(b"not a workbook")
        other = self.folder / "macro.xlsm"
        other.write_text("\n".join(lines(PO)))
        for paths in ([], [self.folder], [other], [self.txt], [self.pdf],
                      [self.xlsx], [self.csv], [self.txt] * 33):
            with self.assertRaises(ValueError):
                read_docs(paths)


if __name__ == "__main__":
    unittest.main()
