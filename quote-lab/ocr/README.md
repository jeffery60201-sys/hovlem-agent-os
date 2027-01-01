# Supplier quote OCR · Q-1042

[Image-only PDF](sample.pdf) · [PNG](sample.png) · [Plain text reference](sample.txt) · [Local engines and limits](../../workbench/ocr/README.md)

This is a fictional single-item supplier quote for LT-12, revision B. Check 1,200 units × USD 5.40 = USD 6,480.00. The lead time is 35 days. Confirm what that period covers before promising a warehouse arrival date.

## Read a local quote

Use Node.js 24 from the repository root. The adapter takes a local path to a trusted file. It returns the recognized text and preserves potential mistakes. No subscriptions, uploads, npm packages or API keys are required.

```js
const { readQuote } = require('./quote-lab/ocr');
readQuote('./quote-lab/ocr/sample.pdf').then(console.log).catch(console.error);
```

- TXT uses UTF-8 and works without an OCR engine. Use this option for the simplest offline trial.
- Windows defaults to Windows PowerShell 5.1 and the built-in English (US) OCR language pack. Linux and macOS use Tesseract with English data and Poppler. Set `HOVLEM_OCR_ENGINE=tesseract` to select the open-source engine on Windows.
- The adapter uses the text output from [the shared OCR engine](../../workbench/ocr/index.js). Downstream quote checks use their own fields and do not rely on the purchase order parser's totals or warnings.
- Use only known local test files. TXT is limited to 128 KiB. PDFs must be unencrypted and no more than three pages. Images must fit within 4096 pixels per side and 12 megapixels. The overall file size limit is 5 MiB. Do not expose the path argument through an untrusted service or commit private quotes.

## Verify the fixtures

```sh
node --test quote-lab/ocr/index.test.js
node quote-lab/ocr/verify.js
```

The first command checks text, file limits, invalid types and malformed inputs without using an OCR engine. The second performs actual recognition on both fixtures, compares every line with the UTF-8 reference, and fails on any change apart from line endings and trailing whitespace. Both files matched with Windows English OCR on 2027-01-02. The Tesseract path remains unverified. The two formats share a single synthetic layout. No general extraction accuracy is implied.

Optional regeneration requires Python 3, Pillow and ReportLab. From this folder run `python generate.py`, optionally with a local TrueType font path. The generator uses Arial on Windows and DejaVu Sans elsewhere. Rendering and recognition can vary by font and environment. Re-run the recognition check after regenerating.

## 繁體中文

先看原始報價單，逐項核對料號、版次、數量、單價及幣別。這份 PDF 只有圖片，辨識時必須實際讀取影像。若本機沒有安裝 OCR，可先用文字檔測試後續流程。每次對外報價前都須人工核對原件和交期起算點。
