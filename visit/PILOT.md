# 訪廠後，哪一天可以回覆買家？

[開啟交期判讀](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=promise) · [English demo](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise) · [程式與操作說明](README.md) · [驗證紀錄](../VERIFICATION.md)

**先試範例 6。** 買家要求 7 月 5 日出貨，工廠拒絕這個日期，改為確認 7 月 9 日。點「判讀出貨承諾」，應分別顯示兩個日期。再於原文最後加一行「工廠取消排程，等通知。」重新判讀，承諾日應清空。兩次判讀都保留原文，供業務回頭核對。此案例使用虛構資料。

**For the English demo** choose Example 6 and run the review. The requested ship date is July 5. The supplier confirms July 9. Read the evidence and review both internal drafts before copying. The page never contacts a supplier or buyer.

## 先盤點，再決定改哪裡

本次以三個公開專案為範圍。先檢視主要說明、介面與現有驗收紀錄，再執行 Agent OS 訪廠模組的測試。其他專案沿用既有紀錄，本次未重跑其整套測試。

| 公開專案及盤點版本 | 可沿用的工作 | 缺口與本次決定 |
| --- | --- | --- |
| [Agent OS · 4f6c83b](https://github.com/jeffery60201-sys/hovlem-agent-os/tree/4f6c83bc49001c30c8951a6fae7b615b06a98162) | [五個外貿角色](../team/README.md)、[訂單工作台](../team/desk/README.md)、[報價](../quote-lab/README.md)、[本機單據與覆核](../workbench/README.md)。訪廠頁已有語音草稿、照片差異、異常追蹤與七日週報。 | 既有「改善期限」無法回答「何時能出貨」。在原頁新增承諾判讀、可持續累積的供應商紀錄、辨識驗證與工時研究。 |
| [Trade Skills · 517dbfc](https://github.com/jeffery60201-sys/hovlem-trade-skills/tree/517dbfcea339751773f65e0f77a699cd6433ead1) | 以買家來信辨認詢價或改版，串起後續採購與文件覆核。 | 買家希望改期不代表工廠答應。保留買方判讀，廠方承諾回到訪廠頁處理。 |
| [Plush Lab · 8cfa957](https://github.com/jeffery60201-sys/hovlem-plush-lab/tree/8cfa957e73d81123f1728bbc47dea28457f4ccd5) | 機芯選項、成本與打樣可行性模擬。 | 打樣評估與量產交期分開。新增絨毛合成圖測試，未宣稱有量產或實拍驗證。 |

三個專案以同一個業務問題串連，沒有在不同網站間自動複製供應商資料。商業版本、客戶檔案、真實報價、照片和錄音均不屬於這份公開範例。

## 從訪廠到覆核

```mermaid
flowchart TD
  A[現場筆記] --> C[逐句標示來源]
  B[錄音或 TXT] --> R[人工核對逐字稿]
  R --> C
  C --> D{工廠是否明確承諾}
  D -->|是| E[並列買家要求與承諾日]
  D -->|否或撤回| F[清空承諾日並追問]
  E --> G[人工核對兩份內部草稿]
  F --> G
  H[核准樣與現場照] --> I{可比對嗎}
  I -->|否| J[同角度重拍]
  J --> H
  I -->|是| K[人工複查差異]
  K --> L[建立改善追蹤紀錄]
  L --> M[按需存入供應商快照]
```

### 1 · [交期判讀](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=promise)

把一張訂單、一個品號、一個批次的對話依先後順序貼入，明確寫出發話人。數字日期以月／日解析，缺年份時保留原文。提供 SKU、PO 與批號標籤可減少混淆。未標示的品號只認有限格式。

- [規則引擎](promises.js)區分期望、預估、附條件、確認、撤回、已出貨與待確認。寄樣、驗貨日、已經發生的出貨不能自動填入未來承諾日。
- 多個品號或互相矛盾的日期會要求人工核實。規則無法理解所有省略、轉述或相對時間。請對照事件時間線、說話人與原句。
- 勾選核對後才開放複製主管和業務草稿。修改文字會清除前次判讀及複製授權。關閉視窗前請自行保存需要的原文。沒有自動對外回信、改單或放行。

### 2 · [辨識驗證](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=proof)

[語音工具](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=audio)可使用瀏覽器內的 Whisper Tiny 或匯入本機 TXT。首次載入瀏覽器模型會連至外部程式庫與模型站，運算在裝置上進行。機密環境請先離線備妥工具與模型，使用[本機說明](FIELD.md)，資料須經授權。

**語音測試**　[這次執行的原始紀錄](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53196182433)包含兩組不同測試。CPU 版使用 faster-whisper Tiny，在三段合成台詞及各自的加噪版共六段上取得下列結果。每段只核對四欄的字面形式，允許預先列出的數字、日期及簡繁變體。白噪音約 12 dB 訊噪比，並未模擬真實機台或多人同時說話。

| CPU 語音 | 乾淨 | 加噪 | 這次觀察 |
| --- | --- | --- | --- |
| 英文 | 4/4 | 4/4 | 件數、日期、姓名、出貨動作命中。乾淨版把 lamps 聽成 laps，品名不在此四欄。 |
| 中文 | 4/4 | 4/4 | 件數、日期、姓名、出貨動作命中。加噪版另有「檢查」同音字錯誤。 |
| 中英混合 | 3/4 | 4/4 | 核對件數、日期、款號、檢查動作。乾淨版把 LT 聽成「0 對」，需回聽。 |

合計 **23/24 欄**。相同句子在兩種條件下重用，無法推估其他錄音的正確率。Chrome 另用量化模型實際跑過中英文各一段，兩次皆有對應語系輸出，中文仍把「檢查」寫成「建查」。瀏覽器結果不計入 23/24。更早的 [eSpeak 測試](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53194701002)曾出現中文空白與循環輸出。保留失敗紀錄，程式現在會攔截空白、部分異常重複及與指定語系不符的草稿。修改轉寫內容後須重新核對，才可以加入筆記。

[圖像工具](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=photo)使用固定構圖的影像差異計算。驗證頁讓你改變亮度、角度、位移與瑕疵，再查看標記。提燈、外箱、絨毛三種繪製測試圖各有十種情境，包括應重拍的過暗、旋轉和過度偏移。30 組皆符合預期。這只驗證已知情境，無法推估真實瑕疵率或授權出貨。

### 3 · [供應商資料庫](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=vendors)

先按「試用範例」，離開範例後再新增自己的供應商代號。可記錄品號、報價幣別與條件、計畫和實際交貨、抽驗數／不良數、客訴及其改善、打樣次數與通過數。沒有跨幣別換算。儲存本次訪廠快照前，須先在主頁建立自己的訪廠紀錄。

| 分項 | 計算口徑 |
| --- | --- |
| 準時交貨 | 實際日期不晚於約定日的批次 ÷ 已登錄實際交貨日的批次。未交批次不在分母。 |
| 抽驗合格 | 全部抽驗合格件數 ÷ 抽驗件數。與不良率互補。 |
| 客訴改善 | 已結案客訴數 ÷ 客訴數 |
| 打樣 | 通過次數 ÷ 打樣次數 |

權重可修改，預設四項相等。缺少樣本的指標不參與加權。供應商資料保存在當前瀏覽器的 IndexedDB。使用者清除網站資料、使用私密視窗或換裝置可能遺失紀錄。等待「已儲存」再重整。備份是**未加密 JSON**，還原檔案限 4 MiB。還原會替換整份資料，請先另存。資料庫和舊版訪廠週報分開管理，快照只保留日期及狀態件數。

### 4 · [工時計量](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=timing)

1. 先選演練或實測。每個編號只用一份原始資料，重置作業內容後再執行另一種方法。單雙號交替先做人工或 AI，降低記憶順序偏差。
2. 分別記人工、AI 操作及人工覆核秒數。關閉工具視窗仍會繼續計時，離開工作時請按暫停。操作紀錄只記類別與經過時間。亦可手動輸入秒數。
3. 跟原文逐項比對，記錄修正次數、錯認承諾、漏掉承諾、日期錯誤及重大錯誤。確認沒有錯誤才填 0。演練和實測須分別匯出，重新載入頁面前請先存成 JSON。
4. 每組至少完成 10 個不同案例才考慮對外說明結果，列出樣本數、時間中位數、重工與錯誤。樣本不足時畫面上的總計只能作過程檢查。請勿把自動測試秒數當成人工作業時間。

**每案節省秒數** ＝ 人工秒數 − AI 操作秒數 − 人工覆核秒數。全組節省率用總節省秒數除以總人工秒數。淨節省 ＝ 節省秒數 × 時薪 ÷ 3,600 − API 支出。全程使用同一幣別，沒有 API 費請填 0。硬體、導入與維護未計入。若重大錯誤增加，應先調查，暫緩採用。

**本次實測狀態**　自動測試在中英文兩個獨立環境各填入 10 組虛構配對，檢查計時、運算、錯誤紀錄與還原。真人實測配對為 0 組。每單節省工時、準確率提升及投資報酬均待測。

## 重跑驗證

在儲存庫根目錄執行。單元測試使用 Node.js 24 和 Python 3.12。五組瀏覽器操作測試需要 Playwright 和 Chrome。可在獨立測試環境安裝，指定 CHROME_PATH 為本機瀏覽器路徑。[GitHub Actions](../.github/workflows/visit-p0.yml) 提供 Ubuntu 參考步驟。

~~~sh
node --test "visit/*.test.js"
python -B -m unittest discover -s visit -p "test_*.py"
node visit/verify-ui.cjs
node visit/verify-field.cjs
node visit/verify-pilot.cjs
node visit/verify-vendors.cjs
node visit/verify-timing.cjs
~~~

如需重跑真實模型，可在 Actions 選 Visit P0 evidence 手動執行。也可在乾淨的 Python 虛擬環境和已設定好 Playwright 的環境執行下列命令。需要網路下載套件與模型，請預留磁碟、流量和 CPU 時間。預設頁面不需要付費 API 或雲端資料庫。未另購推論服務。

~~~sh
python -m pip install faster-whisper==1.2.1 av==16.0.1 piper-tts==1.4.2
python -B visit/real_speech.py --download-tiny --piper
node visit/verify-whisper.cjs --piper
~~~

測試台詞見 [real_speech.py](real_speech.py)，人工標註拼音見 [fixture_voice.py](fixture_voice.py)。略去 --piper 可用已安裝的 eSpeak NG 重現另一條語音路徑。完整轉寫受語音合成、模型、硬體及執行環境影響。[自動品質檢查](DEBUGGING.md)要求 CPU 命中至少 21/24 欄，中、英和中英混合各至少 6/8 欄，數量與日期各至少 5/6。CPU 和瀏覽器每段乾淨語音均須命中至少 3/4 欄，且日期與件數都要正確。缺少片段、語系不符或異常重複會讓測試失敗。通過仍需人工確認品名及款號。

[Whisper CPU 模型](https://huggingface.co/Systran/faster-whisper-tiny)及[瀏覽器模型](https://huggingface.co/onnx-community/whisper-tiny)分開載入。[Piper](https://github.com/OHF-Voice/piper1-gpl) 只用於產生測試音訊。模型、語音及資料集有各自條款，請另查 [Huayan](https://huggingface.co/rhasspy/piper-voices/blob/main/zh/zh_CN/huayan/medium/MODEL_CARD) 與 [Lessac](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/lessac/medium/MODEL_CARD)。本專案不附錄音或模型檔，程式授權不延伸至第三方資產。
