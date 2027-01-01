# 工廠訪廠 AI 助理 · Factory visit assistant

**[試用中文示範](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/)** · [Try the English version](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en) · [Agent OS](../README.md)

抽查 20 盞提燈，有 2 盞 LED 閃爍。品管組的複驗已經逾期，另一筆首件檢驗紀錄卻沒有期限。這時候，哪一件要催？哪一件要先問清楚？

A factory visit often ends with observations scattered across notes. This local tool suggests a topic for each line, flags missing owners or dates and tracks corrective actions. The visitor decides what needs follow-up and reviews the evidence.

## 訪廠後的四個決定 · Field review v3

**[先試範例 6](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=promise)**　買家要 7 月 5 日，工廠只確認 7 月 9 日。哪個日期可以放進回覆？

| 工具 | Try it in English |
| --- | --- |
| [交期判讀](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=promise) | [Ship dates](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise) · Separate requests, commitments and withdrawals. Review the source before copying drafts. |
| [供應商資料庫](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=vendors) | [Supplier records](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=vendors) · Track quotes, delivery, inspection, claims, corrective actions and samples in this browser. |
| [工時計量](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=timing) | [Time study](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=timing) · Compare manual work with assisted work including review time. Export before closing the tab. |
| [辨識驗證](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=proof) | [Recognition tests](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=proof) · Compare three synthetic products under changed light and alignment. See [speech results](PILOT.md). |

[盤點、流程與實測限制](PILOT.md) · [English walkthrough and changelog](RELEASE.md) · [Automated tests and real model run](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53196182433)

供應商紀錄儲存在此瀏覽器。試用範例與自建資料分開。主頁筆記、週報歷史與工時研究各自另存。請勿把備份檔或機密資料放在公開網站。合成語音和圖像測試無法代替產線驗收。

## Field tools v2 · 四個訪廠工具

| 直接試用 | How to use |
| --- | --- |
| [錄音轉筆記](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=audio) | [Voice notes](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=audio) · Record or pick a short clip, transcribe on the device or import a TXT file. Check the text before adding it. |
| [照片比對](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=photo) | [Photo check](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=photo) · Compare a golden sample and an inspection image. Try the defect, clean and misaligned examples. |
| [供應商評分](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=history) | [Supplier scores](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=history) · Inspect the difference between completing work and completing it on time. |
| [主管週報](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=week) | [Weekly brief](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=week) · Pick an end date to refresh the seven-day summary and export the priority list. |

**先試照片和週報。** 樣圖示範提燈的星飾未亮與表面刮痕。歷史示範是另一組虛構資料，兩家工廠共有三次訪廠。四件到期、三件完成、兩件準時。週報會顯示改善達成率 75% 和準時評分 50%。

**[操作說明、模型來源和限制](FIELD.md)** · [Tests and verification](../VERIFICATION.md)

## 跟著範例試一次

1. 開啟範例，點「已逾期」找出 F01。切回「全部」，展開 F01，對照原文、建議分類與英文改善要求，按「確認列管」。
2. 確認 F02，接著在 F03 試按「確認列管」。系統應要求補上改善期限。可以試填 2027-01-05，再完成 F03 和 F04 的覆核。
3. 打開「訪廠報告與英文信」。試著複製英文草稿，或下載內部 TXT 和 Excel 可讀的 CSV。草稿不會自動寄出。
4. 再次展開 F01，先留空佐證試著結案，再填入虛構複驗單號 QA-017，確認後結案。重開報告，F01 會留在內部，但不再出現在追蹤信。
5. 儲存 JSON，重新載入。先前的修正和佐證會保留，所有決策回到待覆核。切換追蹤基準日可重算逾期項目。改動筆記或訪廠日後，請重新整理或還原原文。

## Enter your own observations · 輸入格式

Choose **New visit** to start with a blank form. Use a site or project code, the visit date and the date you want to review against. Use one observation per line. The assistant understands the following labeled fields.

~~~text
外箱條碼掃不到｜負責：包裝組｜期限：2027-01-04｜一般
LEDs flicker during testing | Owner: QA | Due: 2027-01-05 | High
~~~

- Separate fields with `|`, `｜`, `;` or `；`. Use YYYY-MM-DD and High or Normal (重大 or 一般). Maximum 50 lines, 600 characters each. Duplicate observations stay separate.
- The model suggests **quality, packaging, process or delivery**. Low similarity or a close second choice yields **review**. Check the source and matched terms. A suggested topic alone cannot confirm an action.
- Owner, due date and priority are extracted from labels only. Missing, conflicting or invalid values need attention. Dates before the visit block confirmation. The due date itself is on time. Both pending and open findings can be overdue.
- Edit the English request before confirmation. Templates use the reviewed category and limited topic cues. The assistant does not translate arbitrary notes. A change to a tracked item's fields returns it to pending. An unrelated note can be excluded with a reason.
- An open action requires a human-entered evidence reference for closure. The application checks whether text was supplied. It cannot verify a photo, inspection or a factory's claim.
- Only a fully reviewed list with open actions produces a draft. It contains action IDs, dates, categories and editable requests. The app omits the site code, owner, source notes, evidence and closed or excluded items. **Check your own wording** before sending. You control the text placed in the request.

## How the local model works

[model.js](model.js) builds a small supervised nearest-neighbor classifier in memory from **208 synthetic examples**, split equally across four topics and two languages. It compares Chinese character bigrams and trigrams and normalized English words using binary TF-IDF and cosine similarity. The top three examples in each class carry weights of 0.7, 0.2 and 0.1. The model defers if the highest score is below 0.13 or the runner-up reaches 48% of that score. A score is a similarity measure, not a calibrated probability.

[engine.js](engine.js) handles tagged fields, validation, deadlines, decisions and export. [app.js](app.js) presents the suggestions and review controls. The core tracker and photo comparison run without a model download. Selecting voice transcription loads a separate open-source model and runtime as described in [FIELD.md](FIELD.md).

## What the tests show · 測試結果

All notes were written for this project. A separate assistant prepared the evaluation examples without access to the classifier. The first [30 notes](heldout.json) informed vocabulary and scoring changes. They are now **development data**. Exact agreement on those notes moved from 19/30 to 27/30. The [second set](final-set.json) used 40 fresh notes, four per language in each of five categories including review. It was scored after fixing the model.

| Expected class | Correct topic | Deferred to human | Wrong topic |
| --- | ---: | ---: | ---: |
| Quality | 4 | 2 | 2 |
| Packaging | 6 | 2 | 0 |
| Delivery | 3 | 5 | 0 |
| Process | 5 | 3 | 0 |
| Unrelated or unclear | — | 8 | 0 |

Of the 32 actionable observations the model proposed a topic for 20. **18 of those 20 were correct.** It also deferred all eight unrelated or unclear notes. Counting the expected deferrals, exact agreement was **26/40**. Two quality problems involving dye transfer and an out-of-focus projection were labeled packaging. Schedule problems described indirectly often needed a human. See [evaluate.cjs](evaluate.cjs) for every mismatch.

40 則新筆記中，18 則分類正確，8 則正確保留給人工判斷，12 則應分類但未分類，2 則分錯。這組虛構測試不能推估真實工廠的準確率，也未量測實際節省的工時。

## Run and verify

Open `visit/index.html` from a checkout with all its sibling files. Use HTTPS or localhost for the browser speech worker. From the repository root with Node.js 24, run

~~~sh
node --test "visit/*.test.js"
node visit/evaluate.cjs
node visit/benchmark.cjs
~~~

[Browser acceptance](verify-ui.cjs) is optional. With Playwright 1.61.1 available to Node and Chromium installed, run `node visit/verify-ui.cjs`. Set `CHROME_PATH` for an existing Chrome executable. It opens local files offline, uses a clipboard stub and tests both languages without uploading data. The [benchmark](benchmark.cjs) measures warmed parsing and classification only. The [verification log](../VERIFICATION.md) records the environment and run.

## Data handling · 使用範圍

Use fictional or anonymized notes on the public demo. The page processes text in its tab. It does not send messages or approve shipments. JSON, TXT and CSV are **internal, unencrypted files** that may contain all notes and names. Save JSON before leaving to keep progress. Reopening a file rechecks the schema and recomputes model suggestions. Visit scores, persistent supplier records and time study exports have separate formats. The IndexedDB supplier records persist in this browser until cleared. This prototype has no shared database or user access control. This is a single-user prototype.

公開展示限用虛構或去識別筆記。下載檔請自行保管，勿放在公開儲存庫。工具不會自動上傳筆記，沒有多使用者權限、檔案加密或正式稽核流程。現場使用前仍需組織授權和驗收。

[MIT license](../LICENSE)
