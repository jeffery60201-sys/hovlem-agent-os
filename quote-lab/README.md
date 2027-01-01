# Quote Lab · Can the factory meet the buyer’s deadline?

**[Try the interactive case](https://jeffery60201-sys.github.io/hovlem-agent-os/quote-lab/)** · [Image-only PDF](ocr/sample.pdf) · [Text reference](ocr/sample.txt) · [MCP configuration](mcp/README.md) · [Optional local model](local/README.md)

A fictional quote for **1,200 LT-12 Rev B lanterns** lists 35 days. In this exercise that means factory readiness. The buyer's deadline is for warehouse arrival. The sample lane adds 13 calendar days. The quote is for USD 5.40 each, or USD 6,480.00 in goods. This is an independent quotation, separate from the three supplier scenarios in Trade Studio.

## 先試一張報價單

1. 打開[展示頁](https://jeffery60201-sys.github.io/hovlem-agent-os/quote-lab/)，比較原始影像和預填文字。35 天出廠加 13 天運輸，預計第 48 天到倉。如果買家要求第 45 天到倉，應先問工廠能否縮短到 32 天。英文草稿不會自動送出。
2. 把期限改成 50 天，確認轉為待人工覆核。再選「多 1 美分」，展開金額檢查，查看原單行號與 MATH-02 的條文。即使交期足夠，金額不符也得暫停。
3. 以 B 版查「LT-12 燈數和交期」，再改成 A 版。舊版沒有這條運輸依據，系統會暫停回答。查「保固多久」也沒有依據。
4. 另開本機版測試掃描檔。網頁預填已辨識的模擬報價，文字編輯和規範查詢都在瀏覽器完成。真正的 OCR、MCP 和選配模型在本機執行。

| Change | Decision | Evidence |
| --- | --- | --- |
| 45 days to warehouse | HOLD · 3 days late | LOG-13 §4.1 |
| 48 days | REVIEW · no buffer | LOG-13 §4.1 |
| 50 days | REVIEW · 2 days spare | LOG-13 §4.1 |
| Rev A or one LED | HOLD · ask for the current version | SPEC-B §1.3 |
| Total USD 6,480.01 | HOLD · verify one cent | MATH-02 §3.2 |

REVIEW always requires a person to check the supplier's original, price validity and the actual starting point for lead time. No automatic approval, order changes, payment or email.

## Run the entire path locally

[Download the repository](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip) and extract it. Run these commands from its root using Node.js 24. The default text case needs no packages, accounts or model. Actual image recognition requires [a local OCR engine](ocr/README.md). Windows uses the built-in English OCR path by default. An open-source Tesseract and Poppler path is available for separate validation.

~~~sh
node quote-lab/cli.js
node quote-lab/cli.js quote-lab/ocr/sample.pdf 45
node quote-lab/cli.js quote-lab/ocr/sample.png 50 "LT-12 LED count"
node --test quote-lab/core.test.js quote-lab/ocr/index.test.js quote-lab/mcp/server.test.js quote-lab/local/index.test.js
node quote-lab/ocr/verify.js
~~~

The [CLI](cli.js) extracts one trusted local file with the existing [workbench engine](../workbench/ocr/README.md). It starts the [stdio server](mcp/server.js), negotiates the protocol, discovers the tools, submits the extracted text to `quote_review` and queries the current buyer revision with `search_sop`. Results are JSON. HOLD is a business outcome. Exit code 2 indicates usage or runtime failure. The server itself accepts text only and has no file-reading tool.

## How the decision is grounded

- [Review](core.js) checks the single-item template against the active, fixed LT-12 order. Exactly one header and nine distinct labeled fields are required. Unsupported rows, ambiguous values and unrecognized currencies stop the handoff. Both amounts require two decimals. The reader preserves source line numbers and uses integer cents.
- [Retrieval](knowledge.js) recognizes six bilingual topics. It scopes results by item and revision, uses Chinese bigrams and English tokens with TF-IDF cosine scoring, then returns up to three matching source passages verbatim. Uncovered topics, conflicting versions and excessive matches produce NO_EVIDENCE. A score measures lexical overlap, not truth. Free-form synonyms and unfamiliar item formats may be missed.
- [Local RAG](local/README.md) optionally uses Ollama for dense reranking and selection of citation IDs. It renders the selected excerpts directly. Missing or rejected models keep the deterministic result with an explicit reason. Neither generated output nor the separate collection below can modify the purchase checks.

## Try a separate knowledge collection

Use the included fictional PN-80 example to see two revisions without mixing them into LT-12. From PowerShell run the following.

~~~powershell
& { $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  Get-Content -Raw -Encoding UTF8 quote-lab/collection.example.json | node quote-lab/collection.js B "PN-80 交期"
}
~~~

From a POSIX shell use input redirection.

~~~sh
node quote-lab/collection.js B "PN-80 交期" < quote-lab/collection.example.json
~~~

Rev B returns 9 days. Rev A returns 6. Use UTF-8 stdin. [collection.js](collection.js) accepts a single SKU and 1–100 reviewed passages, up to 512 KiB in total. Use the exact keys shown in [the example](collection.example.json). Each passage requires a unique combination of ID, revision and section, a short title, one line of up to 1,200 characters and a topic from `spec`, `quantity`, `terms`, `math`, `lead` or `review`. The curator is responsible for source quality and labels. Use `--local` only after configuring the optional local models. This command does not persist the collection or change the public demo.

## Boundaries

This is a portfolio exercise with synthetic fixtures, a single quotation layout and simplified calendar-day assumptions. Confirm scope, currency, shipping responsibilities, fees and deadlines separately in real negotiations. The browser export includes parsed quote fields. Keep customer data and proprietary quotes out of the public repository and third-party clients. See the [verification notes](../VERIFICATION.md) for the exact tests and remaining gaps.
