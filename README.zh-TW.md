![HOVLEM Agent OS · 訂單到庫存](art/workbench.svg)

# HOVLEM Agent OS · 外貿與製造業工作流程

**[免安裝試用訂單覆核](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/)** · [工業案例](https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/) · [報價改版](https://jeffery60201-sys.github.io/hovlem-agent-os/case/#3-3) · [本機工作台](workbench/README.md) · [English](README.md)

## 總數都是 500 件，為什麼不能接單？

買家要 300 件 P-20、200 件 P-21。工廠把 20 件填錯料號，總件數不變，金額卻差 US$6。[打開範例單](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/)，先按「試著送審」，再套用原單數量。切換覆核人、核准、傳送後，重送一次，確認庫存只扣一次。

瀏覽器版使用預填資料與模擬角色，不需要帳號。可核對 SOP 出處、試算歷史價及下載操作紀錄。[查看驗收方式](demo/README.md) 或試試 [尺寸超差](https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/#2-2)。

## 在本機用一張 PDF 試五個功能

[下載完整專案](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip) · [操作與限制](workbench/README.md)

完整工作台需要 Node.js 24 以上版本。解壓後在 Windows 雙擊 **Start-HOVLEM.cmd**，或從專案根目錄執行 `node workbench/server.js`，再開啟終端機顯示的網址。選「用範例訂單開始」，不需要註冊或付費 API。

| 工作 | 可驗證的結果 |
| --- | --- |
| [訂單 OCR](workbench/ocr/) | 從範例 PDF 讀入兩筆料號與 US$2,540。確認原單金額與明細相符才能送審。 |
| [SOP 文件檢索](workbench/assist/) | 查詢 P-20 B 版孔徑允收範圍，回到文件與行號。查無可用依據則提示補件。 |
| [歷史報價助理](workbench/assist/quote.js) | 用同規格的數量級距估算 400 件參考價格。改版時先核對差異。 |
| [企業與審核](workbench/core/) | 不同企業資料分開保存，建立人不能核准自己的訂單。 |
| [模擬 ERP](workbench/core/erp.js) | 由另一位同事核准再送單。庫存只扣一次，任一料號不足則整筆回滾。 |

公開網頁可直接操作下方案例。工作台在本機執行，支援選配 Ollama 排列文件摘錄及追問順序，金額依規則計算。ERP 只做本機模擬，請使用虛構資料。

## 產品案例

**[製造業產品案例｜圖面改版、尺寸品檢、訂單核對、作業規範查詢](industrial/README.zh-TW.md)** · [English](industrial/README.md)

[![P-20 改版，孔徑加大，公差收緊](industrial/revisions.svg)](industrial/README.zh-TW.md)

同一個料號，孔徑改了 2 mm，公差範圍縮小一半。試著決定哪些資料仍然可用，哪些步驟應該停下來重新確認。

**[產品案例｜改了燈組，舊報價還能用嗎？](case/README.zh-TW.md)**　從一筆 1,200 盞提燈的詢價，看業務、採購如何核對不同版本、交期與最低訂量。[English](case/README.md)

[**開啟 BD 工作台**](https://jeffery60201-sys.github.io/hovlem-agent-os/#bd) · [供應商比價](https://jeffery60201-sys.github.io/hovlem-agent-os/) · [下載單檔離線版](https://github.com/jeffery60201-sys/hovlem-agent-os/releases/download/v0.2.0/HOVLEM-Agent-OS.html) · [v0.2.0 版本說明](https://github.com/jeffery60201-sys/hovlem-agent-os/releases/tag/v0.2.0)

從安排買家跟進，到收到詢價後比較供應商成本，都能在瀏覽器完成。命令列僅支援比價。

[English](README.md) · [比價範例](example.json) · [參與開發](CONTRIBUTING.md) · [MIT 授權](LICENSE)

## 從開發買家到處理詢價

1. 在瀏覽器切到 **BD**，先試用五筆虛構商機。篩選逾期和今天的跟進事項，找出優先聯絡的買家。
2. 選取詢價（RFQ）階段的 **Orchard & Wick**，開啟已有的比價資料，調整到貨期限，再按「存回商機」。新的詢價可按「開始比價」，逐一輸入供應商報價。
3. 按「買家研究指令」產生可複製的研究提示，或按「英文聯絡草稿」編輯符合目前階段的郵件或短訊。請自行確認內容後再使用。程式不會發送訊息或呼叫 AI 服務。
4. 實際聯絡後，按「記錄跟進」，寫下結果、更新階段，並設定下一步和跟進日期。成交或未成交的案件不再列入到期提醒。
5. 切換至與範例分開的個人名單，按「新增商機」開始記錄自己的買家。

八個階段依序為潛在客戶（`lead`）、已聯絡（`contacted`）、已確認需求（`qualified`）、詢價（`rfq`）、已報價（`quoted`）、議價（`negotiating`）、成交（`won`）與未成交（`lost`）。

### 匯入與備份名單

- 在「名單管理」下載 CSV 範本，換掉範例列後匯入 UTF-8 CSV 或 TSV。公司（`company`）必填，日期用 `YYYY-MM-DD`，金額填美元純數字。尚未結案的匯入資料若沒填跟進日期，預設為今天。
- 公司和產品都相同的資料會略過，比對時忽略英文大小寫和頭尾空白。同一家公司若有不同商機，請填入各自的產品。名單上限為 1,000 筆。
- **BD 的 JSON 備份**包含跟進歷程和連結的供應商成本。**BD 的 CSV** 僅包含名單欄位。換瀏覽器或還原完整資料時，請用 JSON 備份。
- 可自行選擇是否啟用瀏覽器儲存。啟用後，個人名單以明文保存在該瀏覽器，同源的其他網頁也可讀取。請妥善保管備份，清除網站資料前先匯出。程式不會上傳名單。

## 供應商比價

預設畫面可比較 1 至 12 家供應商。下載單檔離線版後，直接用瀏覽器開啟即可，無須帳號、安裝或 API 金鑰。若要從原始碼執行，請[下載原始碼 ZIP](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip)，解壓縮後開啟 **index.html**，保留同資料夾內的 JS 及 CSS 檔案。右上角可切換繁體中文與英文。

1. 把「到貨期限」從 45 天調成 50 天，最低總支出由 $6,420 降到 $5,920。改成 33 天時，全部廠商都會逾期。
2. 換成同一產品的可比較報價。單價、運費和開辦費均使用美元，運費按實際訂量填整單金額。請確認貿易條件、目的地和費用範圍一致。
3. 「儲存 JSON」可保留單份比價工作檔，下次用「開啟 JSON」載入。「匯出 CSV」可用試算表查看報價和結果。獨立比價工作檔請在離開前儲存。

### 看懂範例

以下是三家虛構廠商的 LED 提燈報價。需求 1,200 件，限 45 天內到貨。

| 供應商 | 單價 | 實際訂量 | 總支出 | 生產加運輸 | 判讀 |
| --- | ---: | ---: | ---: | ---: | --- |
| Cedar Works | $4.80 | 1,200 | **$6,420** | 37 天 | 準時方案中總價最低 |
| Pine Studio | $4.55 | 1,500 | $7,375 | 34 天 | 最低訂量導致多買 300 件 |
| Moss Supply | $4.35 | 1,200 | $5,920 | 50 天 | 比期限晚 5 天 |

實際訂量取需求量與最低訂量的較大值。貨款先四捨五入至美分，再加上整筆運費與開辦費。同價時優先顯示先輸入者。未輸入的關稅、稅金、驗貨費及箱規倍數都不會自動估算。若改變採購數量，請向廠商重新確認單價與運費。

### AI 協助與資料保護

「AI 分析指令」會在本機產生可複製的文字，預設以代號取代品名、供應商名稱與編號。自行確認仍保留的金額、交期和數量可供分享後，再貼到選用的 AI 工具，請它分析風險並草擬英文詢問信。程式不會呼叫模型、寄信或下單。

JSON、CSV 和命令列產生的指令會保留原名。請將真實報價放在專案目錄之外。回報問題時請改用虛構資料。

## 比價命令列與離線打包

安裝 Node.js 24 以上版本後，可在專案目錄執行下列命令，不需要安裝額外套件。

```sh
node cli.js --lang zh example.json
node cli.js --format brief --lang zh example.json
node --test
node bundle.js
```

最後一行會建立可單獨攜帶的 **dist/HOVLEM-Agent-OS.html**。若需串接自動化流程，可使用 `--format json` 或 `--format csv`。詳細欄位範圍和回傳格式請看[英文說明](README.md#project-format)。
