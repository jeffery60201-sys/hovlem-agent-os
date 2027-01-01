# Verification report · 驗收與實作盤點

## 2027-01-02 · [Factory visit assistant v3 · 訪廠後的交期覆核](visit/PILOT.md)

[Try Example 6](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise) · [Source tested](https://github.com/jeffery60201-sys/hovlem-agent-os/tree/718209e09308a4c04be38d4ca10804b86ba2a930/visit) · [GitHub Actions run](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53196182433) · [Change notes](visit/RELEASE.md)

| Layer | Evidence |
| --- | --- |
| Unit and workflow checks | 83 Node.js tests and 14 Python tests passed locally. The suite also ran on Ubuntu 24.04 in Actions. |
| Browser checks | All five Playwright scripts passed on local Chrome 159 and hosted Chrome 158. Includes the original review/export flow, audio stubs, paired pictures, IndexedDB, backup validation, clock/session behavior and both languages. The new tool dialogs ran at widths of 320, 390, 768 and 1280 CSS pixels. |
| Ship dates | 29 automated test entries in [promises.test.js](visit/promises.test.js). The demo separates a buyer request on July 5 from a confirmed shipment on July 9. A subsequent withdrawal clears that date. |
| Images | 30/30 expected decisions across three synthetic objects under controlled transformations. No field defect rate inferred. |
| CPU speech | Six synthetic clips across three scripts. The real multilingual Whisper Tiny model matched 23/24 selected fields. A mixed-language SKU was missed. Product names were outside this score. |
| Browser speech | Two separate synthetic clips decoded with the real quantized browser model. Both returned text, including a Mandarin homophone error. No browser field accuracy claim. |
| Paired timing | Ten scripted pairs per language, verified independently. No human baseline, field pairs or ROI claim. |

The v2 record below describes the earlier test environment. v3 adds model inference and explicit verification of transcript fields. See [limitations and reproduction](visit/PILOT.md).

## 2027-01-02 · [Factory visit tools v2 · 現場紀錄到主管週報](visit/FIELD.md)

Windows, Node.js 24.24.0, Python 3.12, Playwright 1.61.1 and Chrome 159.0.8154.113. See [commands and scope](visit/FIELD.md).

| Verification | Observed result |
| --- | --- |
| Node.js | 39 test entries passed across the visit folder. Includes eight [image checks](visit/vision.test.js), eight [history checks](visit/history.test.js) and five [cross-feature checks](visit/field.test.js). |
| [Offline CLI](visit/test_transcribe.py) | 10 Python tests passed with a fake speech backend. |
| [Visit UI](visit/verify-ui.cjs) | Passed earlier review, closure, export and restore paths in local Chrome. |
| [Field tools](visit/verify-field.cjs) | Used a simulated microphone, decoded a WAV test signal and checked the worker message path against a mock model. Tested paired PNGs, rejected a misaligned example, imported TXT, validated dates and exported and reloaded history. Checked both languages and four viewport widths. |
| Demo score | Two fictional suppliers, three visits and four due actions. Three closed and two on time. Completion 75%, on-time score 50%. |

No live model weights were available in the test environment. Actual Whisper transcription, physical phone microphones and production photos remain unverified. The browser fixture intercepts downloads of the model runtime. These results establish application behavior on synthetic data only.

瀏覽器測試使用模擬麥克風與替代模型，未量測真實錄音辨識率。照片採固定角度樣圖比對。供應商評分只代表已到期事項的準時結案比例，週報只讀已存入歷史的紀錄。

## 2027-01-02 · [Factory visit assistant · 訪廠異常追蹤](visit/README.md)

Scoped verification on Windows with Node.js 24.24.0, Playwright 1.61.1 and Chrome 159.0.8154.113. This stand-alone example uses synthetic notes only.

~~~sh
node --test visit/model.test.js visit/workflow.test.js visit/visit.test.js
node visit/evaluate.cjs
node visit/benchmark.cjs
node visit/verify-ui.cjs
~~~

| Check | Result |
| --- | --- |
| [Classifier](visit/model.test.js) and [workflow](visit/workflow.test.js) with [regressions](visit/visit.test.js) | All 18 Node test entries passed. One entry runs 23 classifier examples against both module formats. |
| [Evaluation](visit/evaluate.cjs) | Development set 27/30 after tuning. Fresh set 26/40 including eight correct deferrals. Of 32 actionable notes, 18 were classified correctly, 12 deferred and two misclassified. [Error breakdown](visit/README.md) |
| [Offline browser](visit/verify-ui.cjs) | Passed with four widths from 320 to 1,280 px and both languages. Reviewed a missing date, a late action, closure without and with evidence, edits, an exclusion, download and re-import, a broken input file and the clipboard stub. No HTTP requests observed. |
| [Local benchmark](visit/benchmark.cjs) | Warmed processing of 40 lines across 100 runs took 8.87 ms at p50 and 20.69 ms at p95 on this machine. Excludes typing, page load and human work. |

模型只提議分類。標籤解析、追蹤、到期判斷和英文信件由本機程式處理。測試未衡量真實工廠的準確率、改善達成率或人工作業節省時間。

## 2027-01-02 · [Carton Lab · 整箱與價格級距](cartons/README.md)

Windows, Node.js 24.24.0, Playwright 1.61.1, local Chrome 159.0.8154.113. All **23 scoped Node tests** passed. The offline browser check passed separately.

~~~sh
node --test cartons/evidence.test.js cartons/review.test.js
node cartons/verify-ui.cjs
~~~

| Evidence | Result |
| --- | --- |
| [Carton enumeration](cartons/evidence.test.js) | 5,000 quantities × 5 deadlines = 25,000 combinations checked against independently enumerated full cartons. |
| [Saved decisions](cartons/review.test.js) | 12 of 12 saved suggestions matched reference quantity, action and total on this authored set. A forecast substitution failed all three checks. |
| [Browser check](cartons/verify-ui.cjs) | Replayed all 12 cases and deliberate faults, checked draft suppression, tested a clipboard stub, parsed two JSON exports and changed quantities and deadlines. No horizontal overflow in the tested states at widths 320, 390, 768 and 1,260 in Chinese and English. |

The browser test uses local files, an installed Playwright package and Chrome or Chromium. See the [setup and limits](cartons/README.md). The recorded responses come from a single exercise. The fault tests are separate. No live parsing, human time savings or production accuracy were measured.

本次驗證限於獨立的採購練習。每筆詢價先有標註好的數量與到倉期限，再用規則核對已保存的 AI 建議。25,000 組是模擬條件，不能解讀成 25,000 筆客戶訂單。

## 2027-01-02 · [Trade Desk and local archive](team/desk/README.md)

Windows, Node.js 24.24.0, Python 3.12. The combined suite passed 62 JavaScript tests (33 existing team tests and 29 additions) and 20 Python tests. The [setup notes](team/desk/IMPORT.md) list the Python dependencies.

~~~sh
node --test "team/*.test.js" "team/desk/*.test.js"
python -m unittest discover -s team/desk -p "test_*.py"
~~~

| New checks | Passed | Scope |
| --- | ---: | --- |
| [Cases](team/desk/cases.test.js) and [regressions](team/desk/regression.test.js) | 18 | PO, PI, PL, evidence scope, separate inspection and receipt entries, holds and corrections |
| [Prospects](team/desk/prospects.test.js) | 7 | Local filtering, duplicate domains, suppression and draft eligibility |
| [Archive](team/desk/archive.test.js) | 4 | Atomic writes, versions, CLI round trips and superseded reviews |
| [File reader](team/desk/test_read_docs.py) | 6 | Generated XLSX and text PDF fixtures, CSV, text, validation and rejection |
| [Email attachments](team/desk/test_mail_docs.py) and [read-only IMAP adapter](team/desk/test_gmail_one.py) | 14 | Synthetic email and simulated IMAP responses only |

A generated four-sheet workbook made one PO-201 version on two imports. In a separate terminal run, a reviewed order reached SHORT at 688 + 500 and CLOSED after another 12 units. SQLite history preserved the transitions. The [DOM check](team/desk/verify-ui.cjs) also exercised the lead-to-order handoff, document correction, reinspection, duplicate-click protection and internal export. This was a local DOM simulation with linkedom 0.18.13. No live mailbox, live model, production transactions or hosted browser layout were tested.

## 2027-01-02 · [Five-agent trade workflow](team/README.md)

On Windows with Node.js 24.24.0, all 33 tests passed in the three suites below. No tests were skipped.

~~~sh
node --test team/acceptance.test.js team/advisor.test.js team/flow.test.js
~~~

| Suite | Passed | Coverage |
| --- | ---: | --- |
| [Acceptance](team/acceptance.test.js) | 10 | Handoffs, revision and deadline blocks, review order, invalidation and snapshot isolation |
| [Role adviser](team/advisor.test.js) | 10 | Five prompts, strict action IDs, malformed choices, escalation and failure handling |
| [Workflow](team/flow.test.js) | 13 | Replay fixtures, one-cent boundary, audit history, receipt reconciliation, stale reports, concurrent operations, CLI and script load order |

In a separate local DOM simulation, all seven presets were exercised with edit, rejection, retry, reinspection, make-up receipt and reset actions. The test also checked rapid double clicks and captured the clipboard text and JSON using test doubles. This did not test rendered layout, actual browser permissions or the hosted page.

The 19 stored recommendations matched the expected decisions for the supplied examples. The optional Ollama interface was checked using injected replies and missing configuration. No live local model was available for this run. The sample results do not measure production accuracy or commercial savings.

## 2027-01-02 · [Supplier quote, retrieval and local MCP](quote-lab/README.md)

Scope limited to the new Quote Lab on Windows with Node.js 24.24.0. Reproduce from the repository root.

~~~sh
node --test quote-lab/core.test.js quote-lab/ocr/index.test.js quote-lab/mcp/server.test.js quote-lab/local/index.test.js
node quote-lab/ocr/verify.js
node quote-lab/cli.js quote-lab/ocr/sample.pdf 45
~~~

| Scope | Checks passed | What was exercised |
| --- | ---: | --- |
| [Quote checks, retrieval and collections](quote-lab/core.test.js) | 17 | Integer cents, missing values, version filters, citations, a separate PN-80 collection and the client handoff |
| [OCR adapter](quote-lab/ocr/index.test.js) | 5 | File and text handling, validation and failure cases |
| [MCP](quote-lab/mcp/server.test.js) | 8 | Transport, lifecycle, two read-only tools and a real local Node subprocess |
| [Optional local model adapter](quote-lab/local/index.test.js) | 8 | Mock responses only, including reranking, rejected evidence and fallback |
| **Quote Lab total** | **38** | **0 failures, 0 skipped** |

Separate acceptance checks used Windows English OCR on the supplied PNG and image-only PDF. Both reproduced all 10 text lines after line ending and trailing whitespace normalization. These two files depict a single synthetic layout. Running the client on PNG at 45 days produced HOLD with a 3-day shortfall. The PDF at 50 days produced REVIEW with 2 days to spare. TXT at 48 days returned zero buffer. The local process returned LOG-13 and SPEC-B.

A simulated browser DOM exercised the three deadlines, old revision, one-cent discrepancy, missing input, citation lookup, unsupported question, draft copying, JSON export and reset. These checks do not establish production accuracy, live browser rendering or desktop MCP client compatibility. No live Ollama inference or Tesseract recognition was measured. The model-free CLI fallback was exercised. Earlier verification results below refer to their own scopes.

## 2027-01-02 · [Split receipts](receipts/README.md)

The standalone LT-12 receiving exercise has 12 passing checks under Node.js 24.24.0 on Windows. Run `node --test receipts/ledger.test.js`. The accepted total is 688 → 1,188 → 1,188 on replay → 1,200 after the make-up receipt. A changed ID payload or excess quantity pauses posting and the buyer draft until the simulated exception is dismissed. A local DOM simulation exercised the steps, draft, exception handling and reset. This is a separate test run from the historical project reports below. There is no shared database, real shipment, email delivery or cross-session retry protection.

## Earlier verification

2027-01-01 · Windows / Node.js 24.24.0 / Chrome 159 · Synthetic fixtures only

## Scope and baseline / 版本範圍

The public baseline was [97f2d225](https://github.com/jeffery60201-sys/hovlem-agent-os/tree/97f2d2250b57637ac52c0936988684854f219bcc). All 84 tracked files were matched to the Git tree by blob ID before work began. The separate profile and [Plush Lab](https://github.com/jeffery60201-sys/hovlem-plush-lab) were reviewed independently. Existing releases and Git history remain intact.

| Area | Before | In this version | Outside the demo |
| --- | --- | --- | --- |
| Market / 市場 | Buyer research prompt | Linked observations, keyword overlap and interview hypotheses | Automated market sizing and live crawling |
| Development / 開發 | Fixed quote revision scenes | Concept, materials, brief, sample schedule, buyer feedback, reapproval | Engineering sign-off and physical validation |
| Sales / 業務 | Pipeline, reminders, drafts, CSV and JSON | Assortment notes, ICP, authority check and CRM export | Verified contacts and outreach |
| Fulfillment / 履約 | PO reconciliation and simulated ERP | MOQ, stock holds, inspection, ETA exceptions and receipt | Split shipments and production ERP |
| Finance / 成本 | Price, setup and freight | Trade-term scenarios, duties, packing, FX, margin, ROI | Customs classification and audited financials |
| AI / 人工覆核 | BM25 retrieval, optional local ranking, SQLite | Labeled test set, rejection reasons, timing and review API | Live LLM benchmark and authenticated multi-user evaluation |

## Automated checks / 自動測試

Run `node --test` from the project root with Node 24. No npm dependencies are required for the test suite.

| Test group | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Existing quote engine, CLI, bundle, CRM, cases, industrial checks and workbench | 134 | 0 | 0 |
| [Studio domain](studio/model.test.js) | 35 | 0 | 0 |
| [Offline recheck CLI](studio/recheck.test.js) | 2 | 0 | 0 |
| [Evaluation and review API](eval/lab.test.js) | 9 | 0 | 0 |
| **Full run** | **180** | **0** | **0** |

The final local run took 4.87 seconds. This is one test run on one machine. `node bundle.js` also built the legacy BD and quote HTML. The separate Plush Lab suite passed 53/53 at [8cfa957e](https://github.com/jeffery60201-sys/hovlem-plush-lab/commit/8cfa957e73d81123f1728bbc47dea28457f4ccd5).

## Browser acceptance / 瀏覽器驗收

| Test | Observed |
| --- | --- |
| Studio, Chrome at 1440 × 950, 390 × 844 and 320 × 844 | All 15 steps confirmed. Imported a local image and text, exported a full JSON, reloaded inputs, cleared approvals, previewed CRM and tried zero-volume ROI. All 15 individual exports tested at desktop width. No page-width overflow or uncaught browser errors in the final walkthrough. |
| Legacy browser exercises | Ten local paths and preset links at 1440 and 390 px. Original offline v0.2.0 HTML matched its GitHub Release SHA-256. Confirmed deadline changes, JSON, CSV, language and draft controls. |
| Evaluation lab | Checked 1440 × 900, 390 × 844 and 320 × 694. Changed the question set, rejected missing reasons, saved a review, exported and reimported JSON. Local API and SQLite tested. |
| Limitations | Viewports are emulated. No physical phone, Safari or production ERP. The environment did not provide Docker, so only the underlying Node CLI and its exit codes were exercised. The CLI image was not built. |

### Reproduce the decision / 重現流程

1. Open [Trade Studio](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/). Compare the public sources and use the default synthetic inputs. In the first pricing round Cedar qualifies at $6,420 within 45 days.
2. In step 11, try confirming without a current offer. The action is blocked. Select the first B reply. Cedar is $6,660. Select all B replies. Moss is $6,160, with no slack at 50 days. Its $5,920 A price cannot qualify.
3. Add $30 insurance, $420 packaging, $300 hypothetical duty and $180 destination cost. This gives $7,090, before a $60 service reserve. At the fictional $8.75 delivered selling price, the example gives $3,350 gross contribution after the reserve. The model allocates the entire purchase batch to one shipment.
4. Set receipts to 1,199 and try to advance. Stock is short. Restore 1,200 and try March 24 instead of March 23. The tool asks for a delay disposition. Restore March 23 and confirm through margin. Changing the finish or LED count invalidates downstream approvals.
5. In [the evaluation lab](https://jeffery60201-sys.github.io/hovlem-agent-os/eval/), inspect Q5. The expected packaging passage uses different words. Reject it with a reason and export the review log.

## Observed failures / 修正與保留的失敗案例

- A USD 0.145 duty example originally rounded to 0.14. Integer subunits now yield **0.15**. A regression test covers it.
- The word “review” used to be parsed as a revision label. A test now checks both ordinary words and genuine revision labels.
- Narrow quote tables split decimal values across lines. The mobile layout now groups amounts by supplier. The corrected screen was checked again at 320 and 390 px.
- **Open retrieval limitation.** The unmodified six-case set passes **5/6** (83.3%). Two of the six require abstention. The fifth case misses the expected packaging evidence. Changing that query to “carton inserts” gives 6/6 on a different set. The model has not improved. No live model was invoked. Default model API charge is zero. Reported time excludes rendering, network and persistence.
- Source links and release metadata were checked separately from live network delivery. Local tests and a Pages workflow status alone cannot establish HTTP availability for every visitor or download.

## Published walkthrough / 線上驗收

[Agent OS deployment](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53119982709) and [Plush Lab deployment](https://github.com/jeffery60201-sys/hovlem-plush-lab/actions/runs/53118950041) both completed successfully. A separate browser check against the deployed Pages sites on 2027-01-01 confirmed the following.

- [Studio](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/) showed a hold with all A replies, then Cedar at $6,660 and finally Moss at $6,160 with $7,090 landed and zero days of slack.
- [Evaluation Lab](https://jeffery60201-sys.github.io/hovlem-agent-os/eval/) returned 5/6 and explicitly abstained on Q5. A single online run reported 1.50 ms for local retrieval and scoring. This is not service latency.
- The public quote page, BD desk, two mixed-revision presets, order exercise, industrial inspection and Plush Lab factory page all rendered. Both the repository source ZIP and the older quote/BD HTML triggered completed downloads from the published README.

## Evidence and privacy / 資料依據

Public retail snapshots checked on 2027-01-01. [Allsop Moondrop](https://allsopgarden.com/collections/lighting/products/moondrop-lantern-rechargeable-glass-led-lantern) $69.99, [Simple Designs](https://www.homedepot.com/p/331390252) $79.99 and [Pottery Barn Goleta](https://www.potterybarn.com/products/goleta-lantern/?subGroupId=goleta-lantern-SPAF-color-brass-color) from $39.50. Sizes, features and included light sources differ. Prices can change.

The 5% rate is a fictional stress input dated 2027-01-01. It applies only to the example’s assumed $5 per-unit base. No actual U.S. tariff was assigned. [USITC HTS](https://hts.usitc.gov/) is a reference for a subsequent classification review.

公開版以虛構資料運作。商品圖為 AI 概念示意。試算數字不能當作履歷成績或對外承諾。私人作品集、聯絡資料、真實交易、商業版程式與本機資料庫均不隨此專案發布。工作室重新整理後清空，匯出檔由使用者自行保管。
