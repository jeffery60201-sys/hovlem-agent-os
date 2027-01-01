# SPDX-License-Identifier: MIT
"""Build only the synthetic image and image-only PDF from sample.txt.
Requires Python 3, Pillow and ReportLab. No dependency for using a fixture.
"""
from pathlib import Path
import os
import sys

from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen.canvas import Canvas


def build(directory, font_file):
    fields = (directory / "sample.txt").read_text("utf-8").splitlines()
    if len(fields) != 10:
        raise ValueError("Expected a heading and nine fields")
    width, height = 1380, 1800
    img = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(img)
    title = ImageFont.truetype(font_file, 66)
    font = ImageFont.truetype(font_file, 54)
    draw.rectangle((0, 0, width, 21), fill="#05675c")
    draw.text((132, 117), fields[0], font=title, fill="#102e3d")
    draw.rectangle((136, 259, width-136, 263), fill="#05675c")
    for n, field in enumerate(fields[1:]):
        row = 333 + 149 * n
        if n == 6:
            draw.rectangle((92, row-34, width-92, row+103), fill="#e9f5f0")
        draw.text((137, row), field, font=font, fill="#102e3d")
    draw.rectangle((136, 1690, width - 136, 1694), fill="#05675c")
    png = directory / "sample.png"
    img.save(png, optimize=True)
    page = Canvas(str(directory / "sample.pdf"), pagesize=(552, 720), invariant=1)
    page.setTitle("Synthetic supplier quote Q-1042")
    page.setAuthor("HOVLEM demo")
    page.drawImage(str(png), 0, 0, width=552, height=720)
    page.showPage()
    page.save()


if __name__ == "__main__":
    default_font = "arial.ttf" if os.name == "nt" else "DejaVuSans.ttf"
    build(Path(__file__).resolve().parent, sys.argv[1] if len(sys.argv) > 1 else default_font)
