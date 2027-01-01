# HOVLEM Trade Team · 五個外貿 Agent 接力

**[開始演練 · Run the order](https://jeffery60201-sys.github.io/hovlem-agent-os/team/)**　·　[本機模型 · Local model](LOCAL.md)　·　[驗收紀錄 · Verification](../VERIFICATION.md)

**[Open the multi-order desk · 多筆訂單工作台](https://jeffery60201-sys.github.io/hovlem-agent-os/team/desk/)**　從開發名單建立模擬訂單，逐筆比對 PO、PI 與裝箱單，另登錄驗貨與實收。[本機匯入與儲存](desk/README.md)

美國買家要 1,200 盞 LT-12 B 版雙燈提燈。採購看到兩張報價，其中一張便宜 US$180，卻晚了三天。要選哪一家？如果首批只收到 688 件，重送第二張收貨單會不會把差額沖掉？

### 三個操作，走完一張訂單

1. 點「採購」，比較工廠交期加上 13 天運輸後的到倉日。切換 45 天和 50 天，觀察供應商與毛利如何變動。
2. 切到「驗貨異常」。確認報價後，三件重大不良會擋下出貨。模擬改善並取得 R2 複驗紀錄，再由你決定是否放行。
3. 切到「短收 12 件」。依序確認報價和驗貨，檢查 GR-02 重送後仍只有 1,188 件。補收 12 件，再下載紀錄。JSON 含模擬內部成本，請與英文草稿分開使用。

切換情境會開始新一輪演練。若要保留修改前後的差異，直接調整到倉期限或買家單價。履歷示範用的品項、價格、訂單、檢驗與收貨均為虛構。沒有發信、建立真實訂單、通知工廠或變更庫存的功能。

## Why the cheaper quote loses

A buyer needs 1,200 two-LED lanterns in the warehouse by day 45. Both offers in the initial scenario match Rev B and quote FOB Yantian. The additional 13 days are a planning assumption in this exercise.

| Supplier quote | Price per unit | Factory | Warehouse | Decision at 45 days |
| --- | ---: | ---: | ---: | --- |
| Q-1042 | US$5.40 | 35 days | Day 48 | Three days late |
| Q-1048 | US$5.55 | 30 days | Day 43 | Two days of buffer |

At US$8.75 per unit, simulated revenue is US$10,500. The faster supplier costs US$6,660. An additional US$0.70 per unit brings modeled cost to US$7,500. The resulting gross margin is 28.57%. At a 25% minimum, US$8.33 fails and US$8.34 passes. The checks compare integer cents before rounding for display.

## Who owns each handoff?

| Role | Scoped work | Handoff or stop |
| --- | --- | --- |
| 01 海外業務 · Sales | Read the selected buyer email and retrieve the [revision evidence](../quote-lab/knowledge.js) | A confirmed brief opens an RFQ. An option, pending test or conflicting quantity stops the order. |
| 02 採購 · Sourcing | Validate two offers using the [quote checker](../quote-lab/core.js) | Pass the lowest eligible total and arrival day. Hold if neither qualifies. |
| 03 報價 · Pricing | Recalculate cost, revenue and margin, then prepare an English draft | A reviewer checks the proposal. Approval simulates a buyer order. Internal costs stay out of the buyer draft. |
| 04 品管 · Quality | Inspect the sample of 80 under this case’s limits of two major and zero critical defects | A passing lot needs a second review before simulated dispatch. A failure produces a corrective request. |
| 05 物流 · Logistics | Reconcile two batches in the [receipt ledger](../receipts/ledger.js) | Ignore an exact retry, follow up on a shortage, withhold the draft on an overage and close only at 1,200. |

The inspection thresholds are fictional. This exercise covers one SKU and one fixed order quantity. It does not certify quality, model a carrier schedule or estimate actual savings.

## How the agents run

[Roles](roles.js) prepare separate tasks, observations and allowed actions. The [orchestrator](engine.js) passes one handoff at a time. The [model adviser](advisor.js) gets one role-specific instruction and one decision packet per invocation. Its proposed ID must be allowed and must match the independently calculated action. A mismatch or model failure stops the workflow and suppresses that step’s draft. Only the orchestrator changes state.

| Mode | Source of a recommendation | When input changes |
| --- | --- | --- |
| Web or CLI `--replay` | [Recorded AI choices](replay.js) for matching packets | Each unmatched packet individually uses local rules. The UI labels the source for every role. |
| Default CLI | Local JavaScript rules | Recompute from inputs. No model required. |
| CLI `--local` | One locally served Ollama model with five role instructions | Request a new choice for each visited role. An unavailable model stops the run. [Setup and limitations](LOCAL.md) |

For the recording, five separate AI sessions each reviewed one role’s synthetic packets and picked a listed action from the supplied observations. Twelve cases yielded 19 distinct packets across sales (5), sourcing (4), pricing (3), quality (3) and logistics (4). The [replay test](flow.test.js) reconstructs each packet and compares the recorded ID with the tool decision. This small, fixed set measures agreement on these examples only. The web version makes no inference requests. English drafts use templates.

### Run from the repository root

Use Node.js 24. The demo needs no npm install, browser extension, credentials or paid inference service. Keep the repository layout so the shared modules resolve.

~~~sh
node team/cli.js
node team/cli.js --replay --interactive
node team/cli.js --replay --simulate-reviews
node --test team/acceptance.test.js team/advisor.test.js team/flow.test.js
~~~

The first command stops at the first review. Interactive mode requires a terminal and the exact word `REVIEWED` at each gate. The simulation flag marks both decisions as simulated and cannot bypass a hold. To try a shortage, pipe a partial JSON object to the CLI. The following works in PowerShell.

~~~powershell
'{"receivedA":688}' | node team/cli.js --stdin --replay --simulate-reviews
~~~

Read `status` and `active` in the JSON output. Exit code 0 includes normal stops for review and business exceptions. Exit code 2 indicates a configuration, input or model failure. Use `--stdin` separately from `--interactive`.

### Exercise inputs

| Keys | Accepted values |
| --- | --- |
| `intent` | `confirmed`, `conditional`, `option`, `conflict` |
| `warehouseDays`, `fastRevision`, `sellCents` | 1–365 days, A or B, 1–100000 US cents |
| `inspection`, `major`, `critical` | Report number 1–999. Nonnegative defect counts totaling at most 80. |
| `receivedA`, `makeup` | First batch 1–700, additional units 0–700. Batch B is fixed at 500. |

Numeric inputs are integers. Each run keeps state in memory. The [engine](engine.js) checks the role and current version before approval. Editing inputs invalidates the affected step and downstream decisions. Changing defect counts requires a newer report number, generated automatically when omitted. A retry after rejection still requires review. The export records source, proposed and expected IDs, approvals, changes and receipt events. Download before changing cases or refreshing. Versions are local to a single run. The JSON is an exercise log without authentication, persistence or tamper protection.

[MIT license](../LICENSE) · [Return to HOVLEM Agent OS](../README.md)
