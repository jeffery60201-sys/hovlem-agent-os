# AI Evaluation Lab · 提燈文件評測

[Run the interactive lab](https://jeffery60201-sys.github.io/hovlem-agent-os/eval/) · [Lantern studio](../studio/index.html) · [Shared retrieval engine](../workbench/assist/retrieval.js) · [Tests](lab.test.js)

## Can sourcing trust this excerpt?

**Business problem and users.** A buyer requests a change. Sales, product and quality teams need the clause for the right item and revision. A plausible answer from a different drawing can start an incorrect quote.

**My contribution.** I translated a sourcing decision into six bilingual checks. The lab reuses the workbench retriever, compares each answer with a labeled source and separates a human decision from the software's score. The product, documents and decisions in the exercise are synthetic. They do not describe a former employer's transactions.

**Try the workflow.** Open the lab, filter to missed checks and inspect the packaging question. Record why the answer needs review. Export JSON. In the dataset editor, replace the fifth question with `carton inserts` and run again. The exercise illustrates a lexical search limitation. Rephrasing the test changes the benchmark.

**Business impact and next steps.** The report identifies which questions to escalate before reusing a quote. To validate this at a company, have a second reviewer label an authorized holdout set, lock those labels and compare missed answers, unsupported answers and time per review across retrieval versions. No savings or production accuracy are claimed.

## 評測與驗收

提燈改版時，先判斷找到的段落能否支持目前的規格。打開「文件與標準答案」可調整本文、題目、指定文件與預期片段。也可選「應拒答」測試缺少證據時的行為。此處使用獨立測試題組，修改商品工作室的資料不會自動改寫評分基準。

- 每輪接受 1–8 份純文字文件，每份上限 4,000 字元。題目限 1–24 題，每題上限 500 字元。預期片段必須存在於指定文件同一行。
- 計分只看第一則引文的文件代號與逐字片段，或預期拒答時是否確實未提供引文。錯誤、警告及無法取得證據的非拒答題均計入分母。附加引文和語意完整性仍須人工判斷。
- 原始題組有三題應從規格及詢價文件取答，兩題應拒答，另有一題包裝同義詞挑戰。預期基準為 5/6，將第五題改為明確用字後為 6/6。這是小型回歸案例，不能推論其他資料的正確率。
- 人工接受或退回都需填理由。記錄逐筆追加，不改系統分數，也無法放行報價或訂單。每次重新執行會建立新結果，匯入 JSON 僅取題組並重新評測。
- 時間取自 `performance.now()`，含逐題檢索和評分，排除輸入驗證、資料庫寫入、畫面更新及傳輸。離線模式的模型 API 費用為零。費用試算將輸入、輸出 token 分別乘以自填的每百萬單價後加總除以一百萬。未計人力、電力、設備。
- 只使用模擬資料。JSON 含完整原文與覆核理由，請留在私人環境。

## Architecture and local API

The static page works from an extracted repository by opening [index.html](index.html). It reads the shared BM25 script and runs extractive retrieval in the browser. No model, database or network service is required. Reports live in memory until exported. The optional loopback service runs the same scorer with Node.js 24 and SQLite.

```sh
node --test eval/lab.test.js workbench/assist/assist.test.js
node eval/server.js
```

Open the printed local URL. The port is assigned at startup. The default SQLite database is in memory. Set `HOVLEM_EVAL_DB` to a **new private path outside the checkout** for a durable local report and review ledger. Save the returned run ID. This single-user tool has no login, tenant isolation, record deletion workflow or tamper-proof log. Keep it on loopback.

All calls use POST with `Content-Type: application/json` and `X-Hovlem: evaluation` at the printed origin. The request limit is 256 KiB.

| Route | Body | Response |
| --- | --- | --- |
| `/api/config` | `{}` | Model availability and persistence |
| `/api/eval` | `{"dataset":{"documents":[{"id":"PACK","title":"Packing","text":"Use paper inserts."}],"cases":[{"q":"paper inserts","doc":"PACK","needle":"paper inserts"}]},"model":false}` | New run ID, dataset, timings, source excerpts and scores |
| `/api/review` | `{"id":"RUN_ID","index":0,"decision":"reject","note":"Check approved packaging."}` | Append a review and return the report. Use zero-based indices and accept or reject. |
| `/api/report` | `{"id":"RUN_ID"}` | Original report with all review events |

**Optional model.** Follow the [workbench local model setup](../workbench/assist/README.md#optional-local-model). A preinstalled local GGUF model may select passages when the server is started with `--local-model`, the model environment variable is set and the user opts in per run. Model mode is limited to eight questions. This adapter cannot produce a free-form quotation. Inspect each row's actual mode and warnings. The regression suite uses simulated model responses, with no paid service calls.

**Known limits.** BM25 depends on lexical overlap. A correct first passage can coexist with irrelevant later text. Use explicit revision separators for multi-letter codes such as `Rev AB`. Time and labels for one synthetic run do not establish production quality. A review marks evidence quality only.
