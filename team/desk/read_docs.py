# SPDX-License-Identifier: MIT
"""Read small, single-item trade forms. See IMPORT.md for the exact schema."""

import csv
import io
import json
import re
import sys
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path, PureWindowsPath
from zipfile import ZipFile

MAX_BYTES = 2 * 1024 * 1024
COMMON = {"type", "id", "po", "sku", "revision", "quantity"}
PRICE = {"unitCents", "currency", "terms"}
TOKEN = r"[A-Za-z0-9][A-Za-z0-9._-]{0,66}"
SUFFIX = r"[A-Za-z0-9][A-Za-z0-9._-]{0,63}"


def require(condition):
    if not condition:
        raise ValueError("Invalid document")


def normalize(rows):
    fields = {}
    for key, value in rows:
        require(isinstance(key, str) and type(value) in (str, int))
        key, value = key.strip(), str(value).strip()
        require(key in COMMON | PRICE | {"batch"} and key not in fields)
        require(0 < len(value) <= 128 and value.isprintable() and value[0] not in "=+-@")
        fields[key] = value

    kind = fields.get("type")
    require(kind in ("PO", "PI", "PL"))
    require(fields.keys() == COMMON | ({"batch"} if kind == "PL" else PRICE))
    require(re.fullmatch(kind + "-" + SUFFIX, fields["id"]))
    require(re.fullmatch("PO-" + SUFFIX, fields["po"]))
    require(kind != "PO" or fields["po"] == fields["id"])
    for key in ("sku", "revision"):
        require(re.fullmatch(TOKEN, fields[key]))
    for key, maximum in (("quantity", 10_000_000), ("unitCents", 100_000)):
        if key in fields:
            require(re.fullmatch(r"[1-9][0-9]{0,7}", fields[key]))
            fields[key] = int(fields[key])
            require(fields[key] <= maximum)
    if kind == "PL":
        require(fields["batch"] in ("A", "B"))
    else:
        require(re.fullmatch("[A-Z]{3}", fields["currency"]))
        require(re.fullmatch(r"[-A-Za-z0-9 .,()]{1,64}", fields["terms"]))
    return fields


def table(rows):
    require(tuple(next(rows)) == ("Field", "Value"))
    return normalize(rows)


def text_form(text):
    return normalize(line.split(":", 1) for line in text.splitlines() if line.strip())


def spreadsheet(data):
    from openpyxl import load_workbook

    with ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)) <= 512)
        require(sum(item.file_size for item in archive.infolist()) <= 8 * MAX_BYTES)
        require(not any(n.lower().endswith(".bin") for n in names))
        require(b"macroenabled" not in archive.read("[Content_Types].xml").lower())

    book = load_workbook(io.BytesIO(data), read_only=True, data_only=False, keep_links=False)
    try:
        require(1 <= len(book.worksheets) == len(book.sheetnames) <= 16)
        for sheet in book.worksheets:
            sheet.reset_dimensions()  # Check even cells beyond a stale saved range.
            yield table(excel_rows(sheet))
    finally:
        book.close()


def excel_rows(sheet):
    for row in sheet.iter_rows():
        require(len(row) == 2 and all(c.data_type in ("s", "n") for c in row))
        yield tuple(c.value for c in row)


def pdf(data):
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data), strict=True)
    require(not reader.is_encrypted and 1 <= len(reader.pages) <= 8)
    pages = []
    for page in reader.pages:
        text = page.extract_text()
        require(text.strip() and len(text) <= 8192)
        pages.append(text)
    return text_form("\n".join(pages))


def read_file(name):
    path = Path(name)
    win = PureWindowsPath(name)
    require(not win.drive.startswith("\\") and ":" not in str(win)[len(win.drive):])
    require(path.suffix.lower() in (".xlsx", ".pdf", ".csv", ".txt"))
    if sys.platform == "win32":
        from ctypes import windll

        # Removable, fixed, optical or RAM drive. Reject mapped network drives.
        require(windll.kernel32.GetDriveTypeW(path.absolute().anchor) in (2, 3, 5, 6))
    for part in (*reversed(path.parents), path):
        require(not part.is_symlink())
        if sys.platform == "win32":
            require(not part.is_junction())
    require(path.is_file() and path.stat().st_size <= MAX_BYTES)
    with path.open("rb") as source:
        data = source.read(MAX_BYTES + 1)
    require(0 < len(data) <= MAX_BYTES)
    match path.suffix.lower():
        case ".xlsx":
            yield from spreadsheet(data)
        case ".pdf":
            yield pdf(data)
        case ".csv":
            yield table(csv.reader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True))
        case ".txt":
            yield text_form(data.decode("utf-8-sig"))


def read_docs(paths):
    """Return all records in input order or raise ValueError without file details."""
    docs = {}
    try:
        require(1 <= len(paths) <= 32)
        with redirect_stderr(io.StringIO()), redirect_stdout(io.StringIO()):
            for path in paths:
                for doc in read_file(path):
                    key = doc["id"].upper()
                    require(key not in docs and len(docs) < 64)
                    docs[key] = doc
    except Exception:
        raise ValueError("Import rejected. Check file types, fields and limits in IMPORT.md.") from None
    return list(docs.values())


if __name__ == "__main__":
    try:
        print(json.dumps(read_docs(sys.argv[1:])))
    except ValueError as error:
        sys.exit(str(error))
