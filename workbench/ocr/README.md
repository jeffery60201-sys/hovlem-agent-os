# Local purchase order OCR

[Sample PDF](sample-po.pdf) · [Sample PNG](sample-po.png) · [UTF-8 order](sample-po.txt)

The fictional PO-782 lists 300 units of P-20 at US$5.20 and 200 units of P-21 at US$4.90. The total is US$2,540.00. Try a scan, then change a line in the text sample and run the comparison again.

## Run locally

Use Node.js 24. There are no npm packages or hosted OCR calls.

- **Windows** uses Windows PowerShell 5.1, the built-in PDF renderer and the English (US) OCR language pack by default. An explicit `HOVLEM_OCR_ENGINE=tesseract` environment setting selects the open-source path instead.
- **Linux or macOS** uses [Tesseract](https://github.com/tesseract-ocr/tesseract) with English trained data. PDFs require [Poppler](https://poppler.freedesktop.org/) tools `pdfinfo` and `pdftoppm`. Make these available on the server's PATH. On Debian or Ubuntu, the packages are `tesseract-ocr`, `tesseract-ocr-eng` and `poppler-utils`. On macOS with Homebrew, use `tesseract` and `poppler`.
- **Any platform without OCR** can use the UTF-8 text option. Scanned files fail explicitly when the selected engine is unavailable.

Run these commands from the repository root.

```sh
node --test workbench/ocr/ocr.test.js
node workbench/ocr/verify-ocr.js
```

The first command checks parsing and rejection of invalid inputs. The second actually recognizes the image and the rendered PDF, then verifies the order ID, both line items, total and warnings. OCR accuracy varies with the engine and source. The Windows path was tested with the two included fixtures. The Tesseract path needs separate validation on the target machine.

## Input contract

```js
const { extract } = require('./workbench/ocr/index.js');
const result = await extract(bytes, 'order.pdf'); // bytes is a Buffer
// result contains text, method, poNumber, items, total and warnings
```

Use a simple English order with one `PO-782` style reference, one `TOTAL USD 2540.00` line and one row per SKU in this order.

```text
P-20    300    5.20    1560.00
P-21    200    4.90     980.00
```

Quantities must be positive whole units. Money fields use up to two decimal places. Item codes are normalized to uppercase. USD is expected. Check dates, taxes, extra charges, currency, revisions, descriptions and delivery terms manually. The parser may miss unsupported or unreadable rows. Empty warnings do not certify correctness. Require a person to compare the returned data with the original before saving a quote or order.

## Scope and limits

- TXT up to 128 KiB, UTF-8 only. PDF up to three unencrypted pages. PNG or JPEG up to 4096 pixels per side and 12 megapixels. Files up to 5 MiB. Maximum 100 recognized lines of merchandise.
- OCR runs one job at a time per process. Files are processed in a new temporary directory under fixed names, then removed in a cleanup block. No external service, model key or order submission is used.
- This is a local demo for known inputs. Before accepting untrusted documents in a hosted service, use a separate isolated worker with memory, CPU, disk, time and network restrictions. Keep the PDF and image decoders updated. Never commit real customer documents.

## 繁體中文操作

先下載上方的假訂單 PDF 或 PNG，在工作台選擇檔案。核對 PO-782、兩筆料號、數量、美元單價及總價。再把文字範例中的 300 改成 320，保留舊小計，觀察對帳警示。列序需為「料號、數量、單價、小計」。本例只處理基礎英文訂單，辨識結果必須再人工確認。

Windows 使用系統英文 OCR。若選用開源 Tesseract，須在本機裝妥英文資料和 Poppler。未安裝 OCR 時，可先用文字檔測試。
