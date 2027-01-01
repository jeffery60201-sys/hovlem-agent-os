# Split receipts · LT-12

[Open the interactive case](https://jeffery60201-sys.github.io/hovlem-agent-os/receipts/) · [Return to the PO review](../demo/)

An order for 1,200 lanterns arrives in two deliveries. The warehouse retries its second receipt after a missed acknowledgment. Does the outstanding balance still match the physical count?

Follow the green button through the four steps. The controls are in Traditional Chinese and the editable next-update time feeds an English buyer draft.

| Action | Received | Open | Accepted IDs |
| --- | ---: | ---: | ---: |
| A · GR-01 · 688 of 700 | 688 | 512 | 1 |
| B · GR-02 · 500 of 500 | 1,188 | 12 | 2 |
| Retry GR-02 | 1,188 | 12 | 2 |
| A · GR-03 · 12 more | 1,200 | 0 | 3 |

After step one, the email separates the 12 missing units in A from the 500 planned for B. All counts are individual units. No carton size is assumed.

After step two, try an extra 13 for A, change GR-02 to 499, or submit zero units. The first two require review, even after closing the order. The screen pauses further receipts, withdraws the buyer draft and displays the unposted exception. Choose **確認這筆不入庫，繼續演練** to explicitly dismiss that test event without posting any quantity. This restores the prior draft. Zero units are rejected immediately. All three attempts remain in the log.

## Design and limits

- One in-memory ledger per simulated PO line. An accepted ID with identical batch and quantity is a no-op even after closure. Changed data on the same ID is held. A rejected attempt does not reserve an ID.
- Each batch has an independent cap. The full receipt is held when it would exceed the cap. The demo only allows dismissal of a simulated exception. A real discrepancy would require independent review before any corrections.
- Open quantity includes future deliveries. A buyer update offers a follow-up time in Eastern Time and leaves the delivery date unconfirmed. After completion the draft changes to a receipt confirmation. Copying never sends a message.
- All data is fictional. Reset or reload clears the session. No ERP, database, network calls, identity checks, concurrency guarantees or permanent audit trail. A real integration would need durable receipt IDs and atomic quantity updates.

Run `node --test receipts/ledger.test.js` from the project root. No installation or API key is required. The checks cover the ledger and draft logic. For a manual UI check, try the four actions above, edit the next-update time before closing, copy the draft and reset.
