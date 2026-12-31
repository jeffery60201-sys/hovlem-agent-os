# PO-782 · 從錯單到扣庫

[開啟互動體驗](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/) · [買家原單](../workbench/ocr/sample-po.pdf) · [English](#english) · [本機完整版](../workbench/README.md)

一張採購單有兩種零件。業務登錄明細，另一位同事確認後才送進模擬 ERP。設計上的問題是，核對總件數和總價是否足以決定能不能接單？

| 核對項目 | P-20 每件 US$5.20 | P-21 每件 US$4.90 | 件數 | 合計美元 | 結果 |
| --- | ---: | ---: | ---: | ---: | --- |
| 買家原單 | 300 | 200 | 500 | 2,540.00 | 可送審 |
| 初始草稿 | 320 | 180 | 500 | 2,546.00 | 件數合計相同，金額多 6 元 |
| 第二種錯單 | 251 | 252 | 503 | 2,540.00 | 金額正確，兩個料號都不符 |

## 一分鐘驗收

1. 在初始草稿按「試著送審」。應留在草稿，顯示不同的料號數量。
2. 選「套用原單數量」，再選「試算另一種錯單」。總額完全相同，仍應阻擋。
3. 修正為 300 和 200 件後送審。試著自行核准，系統應拒絕。切換為 Morgan，先退回一次，再切回 Jamie 重新送審。
4. 由 Morgan 核准並傳送。兩項庫存應從 1,000／800 變成 700／600。按「重送測試」後應維持不變。
5. 下載文字紀錄，查看錯誤、退回、核准、同步和首次同步耗時。計時從首次操作訂單起算，包含停留時間。下載檔只用於演練。

## 查核依據

- [文件檢索](../workbench/assist/retrieval.js) 使用與本機版共用的 BM25 程式和[範例文件](../workbench/assist/seeds.js)。試查「P-20 B 版孔徑」與「P-20 A 版孔徑」。第一個問題可引用 QC-14 第 1 行，第二個缺少適用證據。
- [報價試算](flow.js) 只選用 Q-218 和 Q-219。300 件單價 US$5.20，500 件單價 US$5.00。400 件插值為 US$5.10，501 件或更換圖面版本需重新詢價。估價不回寫採購單。
- 本頁直接使用虛構明細，不上傳或辨識文件。所有角色及庫存都在同一個分頁模擬，重新整理即歸零。請用[本機工作台](../workbench/)測試 OCR、獨立帳號、持久化與模擬 ERP HTTP API。

## 怎麼衡量導入價值

先給業務兩組難度相近的虛構訂單，分別用現行表單與原型處理，輪換操作順序。記錄每組處理秒數的中位數、錯單漏放數、正確訂單誤擋數和需要主管介入的次數。保留各組筆數和原始紀錄。這些是建議的驗收指標，尚無客戶實測成效。

## English

[Try the browser exercise](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/). Start with the incorrectly allocated 500 units. After correcting the quantities, try the other error where the total price matches. The reviewer must check both lines. Try self-approval, a return to the author and a repeated transfer to see the controls in action.

The static walkthrough uses fictional prefilled data. Roles, approvals and stock changes only live in the open tab. SOP retrieval runs locally and uses the same source as the workbench. Two historical price points bound the estimate. The [local edition](../workbench/README.md#english) adds document recognition, separate users, persistent records and an HTTP ERP simulator.

Run `node --test demo/*.test.js` from the repository root with Node.js 24 or later to check the walkthrough.
