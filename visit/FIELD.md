# Factory visit assistant · 錄音、照片與週報操作

[Open the app](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/) · [English](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en) · [Review workflow](README.md)

本頁適合單人帶著手機記錄問題，回到電腦後覆核。公開版只使用虛構示範。請用去識別資料測試，先取得在場人員同意再錄音或拍攝。需要保留進度時，請分別下載「儲存進度」和「儲存歷史 JSON」。下載內容未加密，請放在受控位置。

## 1. Voice notes · 錄音和逐字稿

- [開啟錄音工具](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?tool=audio)。按「開始錄音」才要求麥克風權限。說完按停止，或選手機錄音檔。可先按「另存錄音」保留副本。單段上限約 2 分鐘、20 MB，能讀取的音檔由瀏覽器決定。手機不支援時請換 WAV 或匯入 UTF-8 TXT。
- 選中文或英文並按「載入 Whisper 並轉寫」。模型首次載入需要網路與足夠記憶體。轉寫結果可能漏字、寫錯數量、轉成簡體或分段錯誤。請每行留一件觀察，核對人名、款號、件數、日期和發話人，勾選確認後再加入筆記。修改文字後須重新確認。責任人、期限和優先度仍需標籤或手動補齊。
- [speech.js](speech.js) handles recording, playback and conversion to 16 kHz mono. [asr-worker.js](asr-worker.js) loads [Transformers.js](https://github.com/huggingface/transformers.js) 3.7.2 from jsDelivr and the quantized [multilingual Whisper Tiny model](https://huggingface.co/onnx-community/whisper-tiny/tree/main/onnx) from Hugging Face. The application passes samples to a local Web Worker after loading. It has no hosted audio transcription endpoint or API key. The third-party downloads require connectivity and may expose network metadata. For sensitive use, review and host dependencies yourself or use approved offline tooling.
- Use the HTTPS site or serve a checkout on localhost, for example `python -m http.server 8000 --bind 127.0.0.1 --directory visit` from the repository root. Opening a local file supports manual notes and TXT import. Browser voice inference needs the worker over HTTPS or localhost.

### Optional offline CLI

Use Python 3.11+ with the open-source [faster-whisper](https://github.com/SYSTRAN/faster-whisper) package and a compatible **local** CTranslate2 Whisper model. Prepare dependencies and model files before going offline. The directory must include model.bin, config.json and tokenizer.json. From the repository root, replace the sample paths with approved local paths.

~~~sh
python -m pip install faster-whisper==1.2.1 av==16.0.1
python visit/transcribe.py recording.m4a --model-dir /path/to/local-model --output observations.txt --language zh
~~~

The [CLI](transcribe.py) uses CPU int8, offline mode and voice activity detection. It refuses to overwrite an existing file and produces a UTF-8 draft. Choose `en` for English or omit the language for auto-detection. Import the result in Voice notes. Public speech tests use simulated inputs and a substitute inference backend. **A real model download and speech accuracy have not been verified here.**

## 2. Photo check · 核准樣與現場照

用相同背景、角度、光線與距離拍攝兩張照片，先傳核准樣，再傳現場照。請留意中央 3:2 的裁切範圍。紅框表示需要看仔細的區域，請自行確認是否為瑕疵。現場照片不會寫進筆記或歷史，只有經你核對的文字會加入追蹤清單。

[vision.js](vision.js) compares local pixels at 384 × 256, aligns small translations of up to eight pixels and compensates for brightness. It groups connected differences of at least 20 pixels. Low detail or poor alignment can trigger a retake. The demonstration uses two illustrated lantern images generated in code. It is a reference comparison, with no trained defect taxonomy. Rotation, reflections, scale changes and tiny defects may lead to false alarms or misses. A clean result cannot certify conformity. Use JPEG, PNG or WebP up to 10 MB, 96 px on the short edge and up to 30 MP.

## 3. Supplier history · 供應商履歷

1. 選「新訪廠」，填寫代號與兩個日期，建立筆記並逐筆確認列管。提交改善佐證時填實際結案日，不能早於訪廠日或晚於追蹤基準日。
2. 在「供應商評分」選「我的歷史」。如果之前存過歷史，先載入最新歷史 JSON。填供應商代號與固定訪廠編號，再按「記入供應商歷史」。同次訪廠用同一編號。新的一次請換編號。儲存相同日期的更新前會要求確認。
3. 另存歷史 JSON。重開筆記檔要重新覆核，舊結案日只作參考。任何重新覆核的項目在記入前不會改變已存歷史。載入另一份歷史會取代分頁裡的歷史，沒有合併功能。
4. 示例資料獨立顯示。訪廠筆記、原文、負責人、佐證與影音不會存進歷史欄位。歷史內有供應商、日期、訪廠編號、異常編號、類別、優先度、狀態與期限。請勿上傳這些檔案到 GitHub。

[history.js](history.js) uses the last saved record for each supplier and visit ID on or before the cutoff. The score is the **percentage of due actions closed on time**, rounded to the nearest whole point. Completion includes late closures. The shared denominator is the number of reviewed actions due by the cutoff. Pending, excluded and future-due actions are outside that denominator. No due work gives no score. The due date counts as on time until the end of that day. Look at the denominator and pending count before comparing suppliers. This score covers follow-up timeliness only.

## 4. Weekly brief · 主管週報

選截止日後自動統計含當日在內的七天。先看本週新增訪廠數和結案件數，再看累計到期事項的準時率、尚未結案的重大事項及逾期編號。只有已記入歷史的資料會出現在週報，請先儲存最新狀態。內容可複製或下載 TXT，沒有背景排程或自動寄信。

Weekly closures use the actual closure dates in the latest available saved records. A later correction or reopening can change a reconstructed report. Save the dated TXT if you need the report as issued. This local snapshot history is editable and does not constitute an audit log.

實際 Whisper 模型與三類合成圖測試請見 [v3 驗證紀錄](PILOT.md)。

## Reproduce the checks

~~~sh
node --test "visit/*.test.js"
python -B -m unittest discover -s visit -p "test_transcribe.py"
node visit/verify-ui.cjs
node visit/verify-field.cjs
~~~

The browser scripts use Playwright 1.61.1 and Chrome or Chromium. Set CHROME_PATH to use an installed Chrome. [verify-field.cjs](verify-field.cjs) intercepts browser requests, uses a fake microphone, supplies WAV test signals, checks the audio worker contract against a stub, and exercises photo import, review, scoring, export and reload. [test_transcribe.py](test_transcribe.py) uses a fake backend. Neither suite estimates transcription quality. No real factory photos, customer files or employee recordings are included.
