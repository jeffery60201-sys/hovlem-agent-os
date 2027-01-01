# HOVLEM Trade Desk · 外貿工作台

**[Open the demo · 開啟工作台](https://jeffery60201-sys.github.io/hovlem-agent-os/team/desk/)**　·　[匯入格式](IMPORT.md)　·　[五個角色](../README.md)　·　[測試紀錄](../../VERIFICATION.md)

A packing list says 1,200 units shipped. Did 1,200 arrive? Work through an order from a fictional U.S. buyer. Check both documents and physical receipts, and see why a failed inspection or a one-cent difference can stop the handoff.

## 面試演練

| 選擇 | 操作 | 預期結果 |
| --- | --- | --- |
| 客戶開發 | 搜尋進口商、查看評分，標記已接洽 | 六筆名單合為五家，起初兩家可產生草稿。標記後，該網域不再顯示開發信。 |
| PO-202 | 比對採購單與形式發票的單價，再模擬收到更正文件 | 相差一美分就暫停，修正後才交給業務與採購。下載紀錄保留舊版。 |
| PO-203 | 點選裝箱異常旁的 PACK-01 | A 批裝箱單僅列 688 件，應裝 700 件。這一步尚未收貨。 |
| PO-204 | 比較 US$8.33 和議價後的 US$8.75 | 在本例的成本、交期下，前者未達 25% 毛利，後者可送人工覆核。 |
| PO-201 | 確認報價，填重大不良 3、致命 0，再以 1、0 複驗 | 第一次驗貨擋下出貨。第二份合格報告仍須人工放行。 |
| PO-201 放行後 | 輸入 A 批 688、B 批 500，再補收 12 | GR-02 重送不會重複入庫，僅在實收達 1,200 件後結案。 |

這是單品演練，只支援 LT-12 B 版、1,200 件、兩批出貨和一次補齊。固定兩個供應商報價、25% 毛利門檻及抽驗規則都屬於案例假設。工作台的訂單流程從已確認的模擬 PO 起跑。收到選配或有條件的詢問時，請用[來信判讀流程](../README.md)先確認買家意圖。

網站只用記憶體，重新整理會清除本頁進度。貼入 JSON 僅供測試虛構案例。下載的內部 JSON 含成本，請與對外草稿分開。頁面不會寄信、發出採購單、通知工廠或更新真實庫存。

## How it works

- [Prospecting](prospects.js) searches a supplied list, groups by normalized web host, applies opt-outs and contact history before filtering, and scores buyer fit. It never crawls the web. Subdomains, subsidiaries and differing domains may need manual reconciliation.
- [Document checks](core.js) compare one PO, one pro forma invoice (PI) and two packing lists (PL). Business discrepancies hold the case. Invalid data types or duplicate document IDs reject the import.
- The [five-role engine](../engine.js) evaluates sales, sourcing, pricing, quality and logistics in sequence. The desk requires a separate inspection entry and separate receipt counts. A PO or PL does not automatically create a receipt.
- The browser uses existing [recorded decisions](../replay.js) only for identical packets. Other inputs use explicit rules. The CLI defaults to rules. The optional local model can propose actions within the same checks.
- [Reference lookup](core.js) combines the [existing LT-12 collection](../../quote-lab/knowledge.js) with scenario-specific checklists. Try `LOG-13`, `SPEC-B`, `PACK-01` or `QC-01`. Reference IDs identify the source. Archived `SPEC-A` is available by exact ID. Missing evidence requires follow-up.

## Local

Use Node.js 24 from the repository root. The static demo, SQLite archive and rule-based review require no npm install or paid model. Open `team/desk/index.html` with a local static server if preferred. Files and accounts are separate from the public page.

~~~sh
node team/desk/local.js lead-sample | node team/desk/local.js add-leads
node team/desk/local.js leads Importer
node team/desk/local.js sample | node team/desk/local.js import
node team/desk/local.js history LT-12
node team/desk/local.js review PO-201 45
node team/desk/local.js audit 1
node team/desk/local.js rules PACK-01
~~~

Type `REVIEWED` at each of two gates. Use `REPORT` before entering the two defect counts, then `RECEIPT` before entering both batch quantities. For a shortage use `MAKEUP` followed by the full balance. The first argument to `audit` is the imported set ID printed by `import`. To try a locally served model, configure [Ollama](../LOCAL.md) and append `--local` to the review command. An unavailable model or disagreement stops the case. No live model is required for testing.

The SQLite file is `history.sqlite` under `.hovlem-desk` in the local application data directory on Windows, or under the user home directory when that setting is absent. Override the directory with `HOVLEM_DESK_DIR` outside the repository. The unencrypted single-user database stores normalized documents, lead rows and review history. Reimporting the same current documents in a different order is idempotent. Changed documents create a new version. A new interactive review always starts without approvals and refuses to save against superseded documents. History is a review log, not a resumable production queue. Use sample data only.

## Documents and email

Follow the [field contract](IMPORT.md). Import one complete PO at a time. Files use strict field layouts, including Excel sheets and selectable text PDFs. Scans and arbitrary invoices need separate extraction and review. Only use trusted, fictional test files.

~~~sh
python team/desk/read_docs.py order.xlsx | node team/desk/local.js import
python team/desk/mail_docs.py example.eml | node team/desk/local.js import
~~~

The mail reader ignores body text and accepts directly attached, named documents. A malformed, unsupported or oversized attachment stops the batch. A single email can be at most 12 MiB. The command uses temporary files for attachment parsing. No raw message or sender is added to SQLite.

An optional [single-message Gmail reader](gmail_one.py) uses a read-only IMAP session for one explicitly supplied INBOX UID. It has no inbox discovery, polling or send action. Run `python team/desk/gmail_one.py INBOX_UID` with the numeric UID in an interactive terminal only if your account permits IMAP and app-password access. The adapter prompts privately and prints the normalized documents. It does not take passwords on the command line. Review any output before local import. Gmail interaction has only been tested with a fake client. The offline .eml path requires no account.

## Verify

~~~sh
node --test "team/*.test.js" "team/desk/*.test.js"
python -m unittest discover -s team/desk -p "test_*.py"
~~~

See [Python dependencies](IMPORT.md) including ReportLab for test fixtures. The optional [DOM smoke check](verify-ui.cjs) runs from `team/desk` with `linkedom@0.18.13` available to Node. Run `node verify-ui.cjs`. This checks interactions with a simulated DOM and captures the generated JSON in memory. It does not test browser rendering or a deployed URL.

[MIT](../../LICENSE) · [Project overview](../../README.md)
