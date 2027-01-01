# HOVLEM Workbench｜外貿與製造業工作台

[English](#english) · [訂單辨識](ocr/README.md) · [文件檢索與估價](assist/README.md) · [多人審核與模擬 ERP](core/README.md)

用一張虛構採購單練習五個工作環節。業務讀取訂單、查作業規範、核對歷史價格，交給另一位同事覆核，再把核准的訂單送到本機模擬 ERP 扣庫。

這是單機執行的多人流程原型。預設流程不需要付費服務、API 金鑰或 npm 套件。請使用示範資料，勿上傳真實客戶訂單、成本、機密圖面或個人資料。

想直接試覆核流程，可以先開[瀏覽器練習版](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/)。線上版本預填原單並模擬角色。要辨識 PDF、建立各自的帳號或測試 ERP API，請依下列步驟在本機啟動。

處理供應商報價時，請使用獨立的[報價覆核練習](https://jeffery60201-sys.github.io/hovlem-agent-os/quote-lab/)。它沿用這裡的 OCR 引擎，另行核對報價版次、金額與到倉時間。[從掃描 PDF 到 MCP 的本機操作](../quote-lab/README.md)

## 啟動

1. 下載並解壓整份專案。安裝 [Node.js](https://nodejs.org/) 24 以上版本，開發測試使用 24.24.0。
2. Windows 可雙擊專案根目錄的 [Start-HOVLEM.cmd](../Start-HOVLEM.cmd)。其他系統或偏好終端機的使用者，可從專案根目錄執行下方指令。
3. 保留終端機視窗，使用啟動時印出的網址。預設為 `http://127.0.0.1:4179`。若瀏覽器沒有自動開啟，請手動貼上網址。按 Ctrl+C 停止服務。

~~~sh
node --version
node workbench/server.js
~~~

若看到 `EADDRINUSE`，先檢查是否已開啟工作台。要另選連接埠，在 PowerShell 執行 `$env:HOVLEM_PORT = '4180'`，再執行上面的啟動指令。macOS 或 Linux 可執行 `HOVLEM_PORT=4180 node workbench/server.js`。

## 第一次展示

| 步驟 | 操作 | 要核對的結果 |
| --- | --- | --- |
| 1 · 讀取訂單 | 進入一鍵示範，以 Jamie 的業務身分載入 [TXT 範例](ocr/sample-po.txt)。也可上傳 [PDF](ocr/sample-po.pdf) 或 [PNG](ocr/sample-po.png) 測試 OCR | PO-782。P-20 共 300 件，每件 US$5.20。P-21 共 200 件，每件 US$4.90。合計 US$2,540 |
| 2 · 查 SOP | 選示例文件，詢問「P-20 B 版孔徑的允收範圍？」。再改查 A 版 | B 版應引用 QC-14 的原文與位置，允收範圍為 11.95 至 12.05 mm。例庫缺少 A 版依據，需再查證 |
| 3 · 比歷史價 | 保留 P-20 B 版、6061-T6、孔徑 12 mm、公差 ±0.05 mm。把估價數量改為 400，再試 501 | 400 件依歷史級距試算，每件 US$5.10，合計 US$2,040。501 件超出範例區間，請重新詢價。這個試算不更改採購單 |
| 4 · 兩人覆核 | 回到 PO-782，確認明細後由 Jamie 建單。切換到 Morgan 覆核，核對後選擇核准或退回 | 建單人不能審自己的單。退回後可用原 PO 號重建修正版，保留先前紀錄 |
| 5 · 傳送至模擬 ERP | 由 Morgan 將已核准的 PO-782 送出，再檢查銷售單號、操作紀錄與庫存 | 初始 P-20 為 1,000 件，扣後剩 700。P-21 從 800 件降到 600。重送相同核准單不會再次扣庫 |

### 更換示例資料

- **文件辨識。** 純文字可直接使用。圖片和 PDF 在 Windows 預設使用 Windows PowerShell 5.1 與系統英文 OCR。Linux、macOS 或指定開源模式時，需安裝 Tesseract 英文資料與 Poppler。詳見[安裝與格式](ocr/README.md)。只測試已知來源的簡單英文訂單。每份最多 5 MiB，PDF 最多三頁，UTF-8 TXT 最多 128 KiB。請對照原始文件，特別確認數量、幣別與附加費。
- **團隊文件。** 在自己的工作區加入已去識別的 SOP 文字，標題註明料號和版次。切換至團隊來源再查詢。示例庫與團隊文件分開檢索。每家企業最多 50 份文件，單份最多 100,000 字元。檢索另有[總量限制](assist/README.md)。請自行排除已過期的文件。
- **歷史報價。** 在估價區使用自訂 JSON 陣列，提供 1 至 200 筆已核對的紀錄，單位為毫米、件、美元單價。下方兩筆可重現 400 件的試算。結果未含運費、開辦費與稅費，不會直接對外報價。

~~~json
[
  {"id":"Q-218","sku":"P-20","revision":"B","material":"6061-T6","qty":300,"hole":12,"tolerance":0.05,"price":5.20},
  {"id":"Q-219","sku":"P-20","revision":"B","material":"6061-T6","qty":500,"hole":12,"tolerance":0.05,"price":5.00}
]
~~~

### 模型、帳號和資料

- **選配模型。** 預設以本機 BM25 排序並摘錄文件，以數值規則試算價格。若已有本機 Ollama 和可用的 GGUF 模型，先關閉 Ollama 雲端功能，將 `HOVLEM_OLLAMA_MODEL` 設為已安裝的本機模型標籤，再啟動工作台。每次查詢可選用模型協助挑選引文或排列追問順序。模型不負責定價。詳見[模型設定與失敗處理](assist/README.md)。
- **多人帳號。** 一鍵示範專用的角色切換會更新工作階段。示範登出即清除該空間。平常使用可註冊獨立公司，由管理員新增業務、覆核人員，再用不同瀏覽器設定檔登入。工作階段有效 8 小時。同公司成員共用文件和訂單。
- **資料落點。** 登記的公司、文件文字、訂單、庫存與操作紀錄保存在 `~/.hovlem-workbench/workbench.sqlite`，Windows 通常是 `%USERPROFILE%\.hovlem-workbench\workbench.sqlite`。停止服務不會刪除此檔。SQLite 檔沒有加密，不要放進版本庫或共用資料夾。
- **使用範圍。** 工作台與模擬 ERP 只監聽本機。沒有直接連接工廠 ERP、出貨或收款服務。請勿對外開放此示範伺服器。要試用原有的靜態展示，可另開 [工業案例](../industrial/index.html) 或 [外貿改版案例](../case/index.html)。

## 測試

從專案根目錄執行。第一行跑自動化測試，第二行需要可用的 OCR 引擎，會實際辨識範例 PNG 與 PDF。模型測試使用模擬回應，實際模型仍需另行確認。

~~~sh
node --test
node workbench/ocr/verify-ocr.js
~~~

## English

This local prototype demonstrates order extraction, procedure lookup, quote estimation, two-person review and inventory updates through a simulated ERP HTTP service. The default workflow needs no paid service, API key or npm installation. Use synthetic records only.

### Start and stop

Extract the entire repository. Install [Node.js](https://nodejs.org/) 24 or later. Development checks used 24.24.0. On Windows, double-click [Start-HOVLEM.cmd](../Start-HOVLEM.cmd). On any platform, run `node workbench/server.js` from the repository root. Open the printed URL, normally `http://127.0.0.1:4179`. Keep the terminal open. Press Ctrl+C to stop. If the port is occupied, set `HOVLEM_PORT` to a free port before starting.

### Run a sample order

1. Enter the demo as Jamie. Load the supplied [text order](ocr/sample-po.txt) or upload the [PDF](ocr/sample-po.pdf) or [image](ocr/sample-po.png). Check PO-782 against the original. P-20 is 300 units at $5.20, P-21 is 200 at $4.90 and the total is $2,540.
2. Select the sample procedures. Ask about the P-20 Rev B hole diameter. Check the original excerpt from QC-14. Add an anonymized procedure and select team documents to search your own material instead.
3. For P-20 Rev B in 6061-T6 with a 12 mm hole and ±0.05 mm tolerance, try 400 units. The estimate is $5.10 each. Try 501 units to see the out-of-range response. The JSON example above supplies the two relevant tiers. Use 1–200 reviewed records. Confirm freight, setup fees, taxes and validity separately.
4. Return to the original PO, check both lines and create the order. Switch to Morgan to approve or reject it. Users cannot review their own submissions.
5. Submit the approved order to the local ERP simulator. Check the sales order ID, audit trail and remaining inventory of 700 P-20 units and 600 P-21 units. Repeating the same transfer does not deduct stock twice.

### Setup and limits

- TXT parsing works without OCR. Windows uses the built-in English OCR engine by default. See [OCR setup](ocr/README.md) for Tesseract, Poppler, accepted formats and limits.
- Local text retrieval and arithmetic run by default. Optional [Ollama assistance](assist/README.md) uses a local model for citation selection and review priorities. Disable cloud features, set `HOVLEM_OLLAMA_MODEL` to the installed model tag before starting, then opt in per request.
- Signing out of the demo clears that workspace. To use separate accounts, register a company and add members and reviewers. Use separate browser profiles to sign in concurrently. Sessions last eight hours.
- Registered workspaces persist in the unencrypted SQLite file `~/.hovlem-workbench/workbench.sqlite`. Keep it private and outside the repository. Both services bind to loopback. Do not expose this prototype to the internet or enter real customer records.
- Run `node --test` from the repository root. Run `node workbench/ocr/verify-ocr.js` separately to exercise the installed OCR engine on the sample files. The automated model tests use simulated responses.
