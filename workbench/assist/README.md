# Local SOP retrieval and quote review

[繁體中文](#本機作業規範查詢與報價覆核)

The workbench can answer from a supplied set of procedures and estimate a unit cost from comparable offers. The default uses Node.js built-ins, local data and no network connection. There are no package or model downloads in these modules.

## Try the functions

Run from the repository root with Node.js 24.

```sh
node --test workbench/assist/assist.test.js
```

```js
const { answer, suggest, documents, history, sampleRequest } = require('./workbench/assist');

async function demo() {
  console.log(await answer({question: 'P-20 B 版孔徑的允收範圍？', documents}));
  console.log(await answer({question: 'How do we handle damaged cartons?', documents}));
  console.log(await suggest({request: {...sampleRequest, qty: 400}, history}));
}
demo().catch(console.error);
```

### What counts as evidence

- Provide **only documents the caller can access**. Each record needs `id`, `title` and `text`. The API does not load another tenant's records or silently seed an empty collection. Keep active versions separate from old copies. Exclude obsolete uploads when importing text. Plain text cannot reliably establish a document's approval status.
- `answer` splits lines into windows of at most 420 code units with 60 units of overlap. It recognizes part identifiers like P-20, explicit revision labels, English tokens, Chinese character pairs and a small set of bilingual manufacturing terms. It filters and scores matches using BM25 over the candidate passages. Each citation includes an exact excerpt, source title, ID and line number. A second number after the line indicates the start position within a long trimmed line.
- `extractive` returns source passages. `abstain` requests clarification when matching evidence is insufficient. This is lexical retrieval, not a semantic equivalence check. Always review the applicable part, revision and clause. A relevant passage may not resolve every part of a question.
- The direct module accepts up to 250 documents, two million combined text code units, 12,000 scanned windows and 6,000 matches. Larger inputs prompt the user to narrow the search. The server may impose tighter limits.

### Quote assumptions

Supply one row per historical offer. A row contains `{id, sku, revision, material, hole, tolerance, qty, price}`. A request omits `id` and `price`. Use mm for hole diameter and bilateral tolerance, pieces for quantity, and USD per piece for price. A row must represent a usable, previously reviewed record. Explicitly unapproved rows and currencies other than USD are excluded. Duplicate IDs for the same SKU among valid rows are excluded.

- Use the median cents per unit for the same SKU, revision, material, hole, tolerance and quantity.
- Between two known quantities, linearly interpolate between the nearest lower and higher tier medians. Round to cents per unit before multiplying by quantity. For 400 pieces of P-20 Rev B, $5.20 at 300 and $5.00 at 500 give **$5.10 each and $2,040 total**.
- With missing fields, changed specifications or an out-of-range quantity, the result has no numeric estimate. Examine `matches` for differences and `basis` for contributing offer IDs. Prices have up to two decimals, dimensions up to six decimals. Quantity must be a positive integer up to one million.

The estimate excludes setup fees, freight and taxes. Verify offer dates, packaging, delivery terms, process changes and current factory capacity separately. No result authorizes an order or sends a quote.

### Optional local model

Use an installed local GGUF model with [Ollama's local API](https://docs.ollama.com/api-reference/show-model-details). Disable cloud features in Ollama with [OLLAMA_NO_CLOUD=1](https://docs.ollama.com/faq) before starting it. Set `HOVLEM_OLLAMA_MODEL` in the workbench server's environment to that model's local tag. Request `useOllama: true` per call. Keep the model host under your control and check its license.

The adapter only targets `127.0.0.1:11434`. It rejects cloud tags and checks local model metadata before sending excerpts. A [structured response](https://docs.ollama.com/capabilities/structured-outputs) determines which evidence keys to cite or which supplier checks to prioritize. The server renders original passages and predefined review questions, never unverified model prose. Only the question and candidate excerpts are sent for SOP retrieval. The quote prompt includes quantities and field-change labels, without price values, customer details or private notes.

Model inspection has a three-second timeout and chat has a twenty-second timeout. If a request fails or the model invents keys, the deterministic result remains available with a warning. Automated tests simulate Ollama. Validate the chosen real model on your own non-sensitive samples before rollout.

## 本機作業規範查詢與報價覆核

**先查文件。** 選擇示例或已授權的團隊文件，試問「P-20 B 版孔徑的允收範圍？」。畫面應引用 QC-14 第 1 行的原文。改問 A 版或 P-21 的孔徑時，示例庫缺少對應版本，請回到文件確認。查詢採關鍵字、雙語製造詞彙和段落排序，沒有向量資料庫。上傳前請排除過期文件，並核對適用版本與權限。

**再看估價依據。** P-20 B 版、6061-T6、直徑 12 mm、公差 ±0.05 mm、300 件的示例單價為 US$5.20。改為 400 件，系統取 300 件及 500 件的同規格歷史級距做線性內插，得到 US$5.10。改成 501 件則超出已知區間，要求重新詢價。報價只供內部參考，未計開辦費、運費或稅費，效期與交期要另行核實。

**模型為選配。** 預設只在本機摘錄文件與計算金額。需要模型時，先確認 Ollama 關閉雲端功能，使用已安裝的本機 GGUF 模型，設定伺服器環境變數 `HOVLEM_OLLAMA_MODEL`，再逐次開啟模型選項。模型產生引文組合或追問順序，金額仍由程式驗算。連線失敗或引用代號不符時會顯示警告並保留本機結果。測試使用模擬模型，實際效果需另以去識別資料驗證。
