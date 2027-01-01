# Factory visit assistant · v3

[Open the demo](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise) · [中文案例與測試結果](PILOT.md) · [Test run](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/runs/53196182433)

## What changed

- A buyer’s requested date now appears separately from the supplier’s commitment. An annotated timeline shows the source, speaker and status. New edits invalidate both internal drafts.
- Voice notes require review of names, dates, quantities and SKUs. The browser and offline CLI reject common failure patterns. A new lab replays 30 synthetic photo cases.
- Supplier records persist in IndexedDB with weighted scores, export, validation and recovery. Demo data stays separate.
- A paired timer tracks manual work, assisted work and review. Synthetic trials and field observations have separate exports.

## A one-minute walkthrough

Open Example 6. The buyer wants July 5. The factory confirms July 9. Read the two dates aloud, then append “Factory: We withdraw our shipment commitment.” and run the review again. Check that the old date is gone. Review the current source before you copy the drafts. Nothing is sent.

Open Recognition tests. Rotate the image by 12 degrees. The tool asks for a retake even when the item contains a simulated defect. To compare workflows, start with the trial group in Time study. Use the same original notes for each run and include the time spent reviewing the result.

## Evidence and limits

One CPU run matched 23 of 24 selected fields in six synthetic clips. It missed a mixed-language SKU. Browser speech produced a Chinese homophone error. No recordings from factory staff or factory-floor photos were used. A human baseline and paired operational measurements are still needed. No time savings or manufacturing acceptance claims are made.

## Optional copy for sharing

### X draft

A buyer asks for July 5. The factory confirms July 9. What happens if the supplier backs out? I built a bilingual review tool that keeps the original quote next to each date. Try Example 6. https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise

### LinkedIn draft

A ship date can change three times in one email thread. In seasonal sourcing, I want to know who agreed to what before I reply to the buyer.

I added a bilingual review flow to HOVLEM Agent OS. It separates buyer requests from factory commitments, flags withdrawals and keeps the source lines visible. I also added local supplier records and a timer that counts the time spent checking the answer.

One synthetic speech test captured the date and quantity but missed the SKU. That is why an operator reviews the draft. My next measurement is a paired field trial of manual and assisted work, including correction time.

Try the fictional case in Example 6. https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise
