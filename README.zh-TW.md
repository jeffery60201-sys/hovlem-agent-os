<img align="right" width="220" src="studio/brass.jpg" alt="Harbor No. 12 古銅色玻璃提燈，原創 AI 概念圖">

# HOVLEM Agent OS · 從選款到出貨

**[90 秒採購挑戰](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/)** · [English demo](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?lang=en&case=1) · [程式與測試](cartons/README.md)

買家確訂 **500 件**，全年預估 **3,000 件**。可以用大量價嗎？先選工廠或暫停報價，再看整箱算式和 AI 當時的建議。試試看買家[核准多訂 4 件](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=2)和[只問多訂 4 件的價格](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?case=3)有什麼差別。

這個短案例使用獨立的虛構報價。完整工作流程則以另一筆 1,200 盞提燈的訂單示範。

[開啟提燈工作台](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/) · [AI 評測](https://jeffery60201-sys.github.io/hovlem-agent-os/eval/) · [驗收報告](VERIFICATION.md) · [English](README.md)

<br clear="right">

| 試用流程 | 哪個環節需要停下來確認？ |
| --- | --- |
| [工廠訪廠 AI 助理](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/) | 從[錄音](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=audio)和[照片比對](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=photo)建立異常，核對[供應商評分](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=history)與[主管週報](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=week)。[本機分類](visit/README.md) · [操作與測試](visit/FIELD.md) |
| [外貿工作台](https://jeffery60201-sys.github.io/hovlem-agent-os/team/desk/) | 篩選進口商、核對 PO、PI 與裝箱單，找出一美分的價差。[文件匯入與測試](team/desk/README.md) |
| [五個外貿 Agent](https://jeffery60201-sys.github.io/hovlem-agent-os/team/) | 把期限從 45 天改到 50 天，看採購為何換廠，再試驗貨異常與短收。[操作與測試](team/README.md) |
| [掃描報價單](https://jeffery60201-sys.github.io/hovlem-agent-os/quote-lab/) | 工廠說 35 天出廠，為何 45 天到不了倉？[本機 OCR、引用依據與 MCP](quote-lab/README.md) |
| [分批收貨](https://jeffery60201-sys.github.io/hovlem-agent-os/receipts/) | 先收 688 件、再收 500 件，重送第二張單，缺貨量仍應是 12 件。[步驟與測試](receipts/README.md) |

**商業問題**　料號沒變，採購表裡卻同時留著兩種規格。最低單價也可能伴隨超買、交期不足或漏算費用。

**使用者**　國外業務、開發 PM、採購、品管與物流主管。

**我的貢獻**　我把美國線商品開發的協調經驗整理成選款、修樣、版次和交付規則，以 AI 輔助實作原型與驗收測試。案例中 1,200 盞提燈、買方、工廠、交易及效益均為個人演練。圖片是原創 AI 概念示意，沒有使用任職公司的客戶資料或未公開設計。

<br clear="right">

## 解法與互動 Demo

先試 [報價再審](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#review)。點「收到第一家 B 版」後，只有 Cedar 的 US$6,660 適用。改成「收到全部 B 版」，Moss 的 US$6,160 剛好能趕上第 50 天。計入模擬包裝、保險、稅費和目的地費用後，Moss 到倉金額為 US$7,090。此時要決定省下的 US$500 報價差額是否值得承擔零天緩衝。

從首頁按「開始演練」可以完整走完 15 步。允許跳到任一頁試算，正式確認前須逐步覆核。更動上游條件會撤回後續確認。每一步都有修改、驗證和 JSON 匯出，匯入草稿後須重審。圖片只在當次本機頁面預覽。無寄信、下單或支付功能。

| 工作流程 | 可以驗證的決策 |
| --- | --- |
| [市場情報](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#evidence) | 比較三個公開美國商品頁、標記可比限制，對照買手用語與樣本描述，列出待訪談的差異點。 |
| [商品開發](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#brief) | 本機參考圖、文字風格檔、設計指引、材質工藝、包裝、首樣與修樣日期、買方選款和改版。 |
| [海外業務](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#sales) | 核對通路與採購權、檢查英文草稿，匯出單筆商機給原有 [BD 漏斗](https://jeffery60201-sys.github.io/hovlem-agent-os/#bd)。匯入前請備份舊清單。 |
| [到岸成本](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#cost) | EXW、FOB、CIF 採不同的費用加計方式。調整主運費和匯率，觀察對毛利及台幣支出的影響。 |
| [供應鏈控制](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#qc) | 把入庫量改為 1,199，驗證庫存不足能否擋下出貨。再試驗貨超標和交期延誤。 |
| [AI 評測](https://jeffery60201-sys.github.io/hovlem-agent-os/eval/) | 查看來源、正確率、漏答、耗時、成本假設與人工退回理由。另有[本機 API](eval/README.md)。 |
| [ROI 試算](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#roi) | 比較人工與輔助的工時、錯誤成本、每月淨效益及回收期。淨效益不為正時顯示無法回收。 |

## 系統架構

[流程規則](studio/model.js) 沿用[比價引擎](engine.js)、[原始改版案例](case/review.js)及[業務漏斗](pipeline.js)。[瀏覽器介面](studio/ui.js)負責輸入、操作紀錄和匯出。[本機工作台](workbench/README.md) 提供 SQLite、OCR、雙人覆核、模擬 ERP API 及選用的本機模型排序。Pages 不會啟動這些服務。

## 測試結果與商業價值

[驗收報告](VERIFICATION.md) 記錄重現方式及未通過的題目。原始檢索評測答對 5/6，包裝題因同義詞漏答。此設計協助識別需要原文覆核的回答，也把舊版報價、超購量和時程風險放在同一個決策點。尚無真實營收、效率或導入成效統計。

## 限制與後續驗證

三個競品頁只代表查閱當時的樣本，無法推算市場需求。5% 為本例自訂稅務壓力情境。[USITC 稅則](https://hts.usitc.gov/) 僅提供查核入口，實務須另核分類、原產地、進口日、估價、附加稅及排除條件。切換貿易條件時需重新輸入同口徑報價。本例採整批交貨，參考圖片由人員目視判讀。

下一步以經授權的去識別資料比較錯用版次、誤擋和處理時間，再評估如何把[整箱採購挑戰](cartons/README.md)的箱規檢查整合到主流程，並測試分批出貨、保留測試集與多人覆核權限。商業版核心、真實名單與帳密均留在公開專案之外。

## 離線版與獨立重算

[下載完整 ZIP](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip) 解壓後開啟 **studio/index.html**。離開前點「匯出全部」。舊版單檔下載僅含比價與業務漏斗。Node.js 24 可用完整匯出檔重新驗算，忽略檔案中的核准紀錄及總額。回傳碼 0 為試算完成、1 為格式錯誤、2 為流程尚有異常。容器命令與建置限制請見[英文說明](README.md#offline-use-and-independent-checks)。

## 原有訂單與製造案例

[訂單覆核](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/) · [工業案例](https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/) · [報價改版](https://jeffery60201-sys.github.io/hovlem-agent-os/case/#3-3) · [本機工作台](workbench/README.md)

### 總數正確，為什麼不能接單？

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
