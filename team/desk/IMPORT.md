# 匯入虛構交易單據

在專案根目錄使用 Python 3.12。只讀文字檔和 CSV 時可直接執行。Excel 需要 openpyxl，PDF 需要 pypdf。

```sh
python -m pip install "openpyxl>=3.1.5,<4" "pypdf>=6.10,<7"
python team/desk/read_docs.py order.csv invoice.pdf packing.xlsx
```

請將範例檔名換成本機檔案路徑。全部驗證成功後，標準輸出會印出一個 JSON 陣列，依檔案與工作表順序排列。任一筆失敗時，程式會回傳非零狀態，標準輸出留空，錯誤訊息不含檔名與欄位內容。程式不會上傳檔案。

## 測試資料

以下是完整的 `order.csv`。每份單據僅限一個品項，欄位名稱區分大小寫，欄位順序不限。

```csv
Field,Value
type,PO
id,PO-201
po,PO-201
sku,LT-12
revision,B
quantity,1200
unitCents,875
currency,USD
terms,FOB Yantian
```

Excel 每張工作表使用相同的兩欄表格，第一列必須是 `Field` 和 `Value`。PI 沿用 PO 欄位，例如將 `type` 和 `id` 改為 `PI` 和 `PI-201`，保留 `po` 為 `PO-201`。

TXT 和可選取文字的 PDF 每行一個欄位。以下是一份完整的裝箱單。

```text
type: PL
id: PL-A-201
po: PO-201
sku: LT-12
revision: B
quantity: 688
batch: A
```

- PO 的 `po` 必填且等於 `id`。每張單號以類型和連字號開頭。單號尾碼上限 64 字元，品號和版次各限 67 字元。首字元限英數字，其餘可加點、底線或連字號。
- `quantity` 和 `unitCents` 為正整數，上限依序為 10,000,000 和 100,000。單價 875 表示 8.75。`currency` 為三個大寫英文字母，`terms` 最多 64 字元，限半形英數字、空格、點、逗號、括號和連字號。PL 只填批次 A 或 B，省略價格、幣別及條件。
- 拒絕重複單號（不分大小寫）、重複欄位、多餘欄位、空值、缺欄及公式。CSV 與 TXT 使用 UTF-8。此步只驗證各單格式，跨單比對由後續流程執行。

## 範圍與驗證

僅供可信任的本機示範檔案使用。每次最多 32 檔、64 張單，每檔最多 2 MiB。每本 XLSX 最多 16 張工作表、512 個封裝項目及 16 MiB 解壓大小。PDF 每檔一張單，最多 8 頁，每頁須有文字且不超過 8,192 字元。不支援巨集、加密 PDF、掃描影像辨識或任意排版的發票。解析器沒有隔離執行環境，請勿直接處理陌生附件。

測試另需 ReportLab 以產生臨時文字 PDF。測試也會建立臨時活頁簿，全程使用虛構資料。

```sh
python -m pip install "reportlab>=4,<5"
python -m unittest discover -s team/desk -p test_read_docs.py
```
