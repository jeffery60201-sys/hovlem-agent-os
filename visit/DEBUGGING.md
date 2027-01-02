# When a transcript can change a shipping promise

[Try the bilingual review](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise) · [Quality checks](../.github/workflows/visit-p0.yml) · [Test fixtures](real_speech.py) · [中文驗證紀錄](PILOT.md)

A buyer asks for July 5. The factory confirms July 9. An operator deciding what to promise has to preserve both dates and the identity of each speaker. Even a transcript that gets those dates right can contain a wrong item number.

I tested the CPU and browser paths separately with fixed synthetic speech. Three early runs exposed different failures. Keeping their logs made it possible to check whether a new test would have detected the old bug.

## Three failures and three fixes

| Evidence | What happened | Change |
| --- | --- | --- |
| [Run 1 · Audio decoder](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53194475913) | The installed decoder rejected the metadata_errors argument before recognition started. | Pin PyAV 16.0.1 alongside faster-whisper 1.2.1 and decode actual WAV input in CI. |
| [Run 2 · A weak success condition](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53194701002) | The CPU path returned empty Mandarin text and matched 8/24 fields. The browser returned repeated characters and its old nonempty check passed. | Keep the failed baseline. Add fixed Piper fixtures, reject empty or looping text and score specific fields in both paths. Changing the voice also changed the test distribution. |
| [Run 3 · Mandarin fixture](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53195519565) | Generating a Mandarin test voice imported an unavailable g2pw module. | For these fixed synthetic phrases, encode reviewed pinyin with the supplied voice alphabet. This does not transcribe incoming audio or supply an answer to Whisper. |

## What now fails the build

The same scorer checks the browser and CLI. Each clip has four labeled fields. Quantity, date and action are common. The fourth field is either a person's name or an item code. Accepted spellings and numerical variants are visible in [the scorer](real_speech.py). Missing cases, unexpected scripts and repeated fragments fail the check.

| Check | Required minimum | [Measured run](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53297053673) |
| --- | --- | --- |
| CPU, six clips | 21 of 24 selected fields | 23 of 24 |
| CPU, English / Mandarin / mixed | 6 of 8 in each group | 8 / 8, 8 / 8, 7 / 8 |
| CPU, quantities and dates | 5 of 6 for each | 6 of 6 for each |
| Each clean clip, both paths | Correct date and quantity plus at least one more field | Passed |
| Browser, two clean clips | Each must pass independently | 8 of 8 total |

The CPU test uses one clean and one noisy rendering for each of three phrases. The browser adds two separate clean runs. Match counts are neither a word error rate nor an estimate of accuracy in a factory. The CPU missed the letters LT on one mixed-language clip. The browser scored all eight fields while still miswriting a different Mandarin word. A higher score with a different voice does not establish a production improvement.

### A missed quantity deserves a warning

[A second run](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53297374506) matched **22/24** on CPU. Under noise, the Mandarin output changed 500 units to 100. The six dates were correct, five of six quantities matched and the mixed SKU was still wrong. The noisy quantity met the aggregate allowance while remaining unusable for that individual order. CI now highlights each missed field in the job summary, even if the overall run passes. A clean quantity error fails the run immediately at evaluation.

## The human decision

1. Listen again for the SKU, quantity, date and person speaking. An operator has to confirm the transcript. Editing it resets that confirmation.
2. Compare the request and the factory commitment side by side. Example 6 shows two dates. Append “Factory: We withdraw our shipment commitment.” The old commitment should disappear after review.
3. Read the evidence before copying either draft. No message is sent. Production validation still needs approved field recordings, physical inspection photos and paired human time studies.

## Reproduce and debug

Start with [the offline unit tests and model commands](PILOT.md). Run the Visit P0 evidence workflow manually for the full browser and CPU paths. Search the job log for VOICE_RESULT and BROWSER_RESULT. Compare individual fields before changing a threshold. Only fixed synthetic clips belong in the public workflow.

The [quality tests](test_real_speech.py) exercise an incorrect clean date, missed noisy fields, a wrong SKU, incomplete coverage, repetition, wrong scripts and individual language floors. Replaying [the earlier passing fixture](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53196182433) still passes both gates. Replaying the failed second run now rejects the browser output as well as the CPU result.
