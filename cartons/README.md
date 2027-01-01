# Carton Lab · 整箱採購挑戰

**[試做第一題](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/)** · [Try it in English](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?lang=en&case=1) · [Back to Agent OS](../README.md)

> We’re placing a trial for 500 pieces. Our annual forecast is 3,000. Please quote the trial as is.

你是美國線業務。先看兩家工廠的箱規和價格，選 A、B 或暫停。對照算式後，試試把預估量誤當訂單，看哪些欄位不符、草稿是否被攔下。整個練習使用虛構買家、工廠和金額。

| What changed? | 決策關鍵 |
| --- | --- |
| [500 pieces today](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=1) | 3,000 件是年度預估。只能按這一批計價。 |
| [504 approved](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=2) | 採購書面同意加 4 件。看看哪家能整箱出貨。 |
| [504 as an option](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=3) | 買家只問替代方案，原訂量維持 500。 |
| [Day 42](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=4) → [Day 44](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=7) | 同樣確訂 3,000 件，到倉期限差兩天就會換廠。 |
| [PO discrepancy](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=12) | 客戶資料互相矛盾，先釐清數量。 |

## What counts as an eligible offer?

For one LT-12 Rev B release, require the exact approved quantity, full cartons, minimum order and on-time warehouse arrival. No split, automatic increase or combining future orders. Both offers are USD per unit, FOB Yantian. Arrival days are supplied assumptions. The comparison excludes freight, duty, margin and selling price.

| Offer | Carton | Minimum | Price for the entire release | Arrival |
| --- | ---: | ---: | --- | ---: |
| A | 24 | 480 | US$5.60, then US$4.80 from 3,000 | Day 44 |
| B | 20 | 500 | US$5.85, then US$5.20 from 1,200 | Day 41 |

<details>
<summary>Why can buying four more cost less? · 為什麼多訂 4 件反而少付？</summary>

- **500 confirmed**. B can supply 25 × 20 at US$5.85 each, totaling US$2,925. A would need 21 × 24 and cannot add units without approval. Applying US$4.80 to 500 gives an invalid US$2,400 estimate. The US$525 gap illustrates a possible costing error.
- **504 confirmed**. A now fits 21 cartons and costs US$2,822.40. The approved alternative costs US$102.60 less in this model. It also arrives three days later.
- **500 件與 504 件是不同的授權條件**。多買的選項可以提出，仍需買家同意。上述金額是模擬貨款差額，無實際節省或成交紀錄。

</details>

## Evidence and AI boundaries · 判讀依據

1. [cases.js](cases.js) contains 12 authored emails with separate reference quantity and deadline fields. A separate AI assistant received the emails, offer terms and task together in one session without the reference answers. The three output fields per case are saved here. This is a small recorded exercise with no estimate of accuracy on unseen email.
2. [engine.js](engine.js) computes supplier eligibility from the reference fields, using integer cents. A blocked supplier has no total. A proposed carton increase is for discussion only. The checker compares quantity, supplier or hold, and total. It cannot detect a bad reference label by itself.
3. [app.js](app.js) compares your choice with the rules and displays the saved suggestion. The fault button deliberately substitutes the forecast decision on case 1 or changes the total on other cases. It suppresses the draft and export until you leave the fault test. Deliberate errors are separate from the recorded AI responses.
4. Editing quantity or deadline switches to rules only. English drafts use templates for human review. The local JSON export contains internal amounts, proposal and decision. Keep it separate from buyer correspondence.

頁面不會即時呼叫模型或自動讀信。自訂條件只跑規則，英文草稿由範本產生。本頁不寄信、不下單，也不會把資料傳給其他案例。[外貿工作台](../team/desk/README.md) 另有多筆訂單與文件核對練習。

## Reproduce the checks

Open `cartons/index.html` from a checkout with `studio/brass.jpg` intact. No API key, server, package installation or build step is required for the exercise. From the repository root with Node.js 24, run

~~~sh
node --test cartons/evidence.test.js cartons/review.test.js
~~~

- [evidence.test.js](evidence.test.js) checks 1–5,000 units against independently enumerated carton counts on days 40, 41, 43, 44 and 45. These are 25,000 quantity and deadline pairs. It also tests minimums, missing quantity, invalid inputs and the price breaks.
- [review.test.js](review.test.js) checks the recorded decisions, deliberate errors, confirmed changes and draft content.
- Optional browser check with Playwright 1.61.1 and a local Chromium browser available to Node. Set `CHROME_PATH` for an existing Chrome executable or use Playwright’s installed Chromium. Run `node cartons/verify-ui.cjs`. The [script](verify-ui.cjs) opens a local file offline, uses a clipboard stub, exercises downloads and checks both languages at four widths.

The public example uses the repository’s [MIT license](../LICENSE). The lantern image is an AI concept illustration from the [studio](../studio/).
