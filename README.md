<img align="right" width="220" src="studio/brass.jpg" alt="Harbor No. 12, an original AI concept rendering of a brass-finish lantern">

# HOVLEM Agent OS

[![Public health](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/workflows/public-health.yml/badge.svg?branch=main)](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/workflows/public-health.yml) [![Visit and speech quality](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/workflows/visit-p0.yml/badge.svg?branch=main)](https://github.com/jeffery60201-sys/hovlem-agent-os/actions/workflows/visit-p0.yml)

[Engineering case study · Recovering from three speech pipeline failures](visit/DEBUGGING.md)

**[Try the 90-second sourcing challenge](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?lang=en&case=1)** · [繁體中文](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/) · [Code and tests](cartons/README.md)

A buyer confirms **500** lanterns and forecasts **3,000** for the year. Can you use the volume price? Pick a supplier or pause, then inspect the math and the recorded AI answer. Try [four extra units approved](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?lang=en&case=2) and [four extra units as an option](https://jeffery60201-sys.github.io/hovlem-agent-os/cartons/?lang=en&case=3).

The challenge uses its own fictional quotes. The longer walkthrough follows a separate 1,200-unit order.

[Open Trade Studio](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/) · [繁體中文](README.zh-TW.md) · [AI Evaluation Lab](https://jeffery60201-sys.github.io/hovlem-agent-os/eval/) · [Verification report](VERIFICATION.md)

<br clear="right">

| Try a workflow | What should stop the order? |
| --- | --- |
| [Factory visit assistant](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en) | [Which ship date did the factory confirm?](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=promise) Check the source, [compare images](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=proof), [review supplier records](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=vendors) and [time the work](https://jeffery60201-sys.github.io/hovlem-agent-os/visit/?lang=en&tool=timing). [Walkthrough](visit/RELEASE.md) · [Tests and limits](visit/PILOT.md) |
| [Trade Desk](https://jeffery60201-sys.github.io/hovlem-agent-os/team/desk/) | Match a PO, invoice and packing list. Catch a one-cent discrepancy. [Imports and tests](team/desk/README.md) |
| [Five trade agents](https://jeffery60201-sys.github.io/hovlem-agent-os/team/) | Track two quotes, a failed inspection and a shortage. [Replay and local model](team/README.md) |
| [Scanned quote](https://jeffery60201-sys.github.io/hovlem-agent-os/quote-lab/) | A 35-day factory lead can miss a 45-day warehouse deadline. [OCR, retrieval and MCP](quote-lab/README.md) |
| [Split receipts](https://jeffery60201-sys.github.io/hovlem-agent-os/receipts/) | Receive 688 and 500 units, then retry the second receipt. The shortage should stay at 12. [Tests](receipts/README.md) |

**Business problem.** A product can keep the same item number after a revision. The cheapest response may describe yesterday’s product. Even an up-to-date quote can miss the ship window or require more units than the buyer wants.

**Target users.** Export sales, product developers, sourcing teams, quality reviewers and operations managers.

**My contribution.** I used my experience coordinating U.S. seasonal products to define the buyer handoff, revision rules and acceptance checks. I built this independent, AI-assisted prototype around a fictional request for 1,200 lanterns. The concept image is AI-generated. The sample transaction, supplier prices, tax assumptions and business outcomes are simulated.

<br clear="right">

## Solution and interactive demo

Start with [the revised quotes](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#review). Choose **收到第一家 B 版**. Cedar is the only current offer. Choose **收到全部 B 版**. Moss now qualifies at the 50-day limit. Its $6,160 quote becomes $7,090 after modeled add-ons. Ask whether the $500 difference justifies **zero days of buffer**. Change the deadline to 33 days to see the hold.

The UI uses Traditional Chinese with English section labels. Select **開始演練** to work through all 15 decisions. You can preview any stage. To confirm a purchase order, first confirm the preceding stages in order. This is an in-memory training case. It sends no messages, orders or payments.

| Workflow | What to inspect |
| --- | --- |
| [Market intelligence](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#evidence) | Compare three linked U.S. listings, annotate features, review keyword overlap and identify a hypothesis for a buyer interview. |
| [Product development](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#brief) | Preview a local reference image, import a plain-text style guide and edit the concept, materials, tooling assumptions, packaging, sample dates and feedback. |
| [Sales and CRM](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#sales) | Evaluate a hypothetical distributor, check purchasing authority and review the English draft. Export a lead for the existing [BD desk](https://jeffery60201-sys.github.io/hovlem-agent-os/#bd). Back up the desk before importing. |
| [Landed cost](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#cost) | Compare EXW, FOB and CIF scenarios, then inspect the cost of packaging, freight, currency and the assumed duty base. |
| [Supply chain](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#qc) | Change received quantity to 1,199. Try a late arrival or excessive defects. Each unresolved exception blocks confirmation. |
| [AI evaluation](https://jeffery60201-sys.github.io/hovlem-agent-os/eval/) | Inspect the first retrieved passage, expected source, missed answer, time, estimated token cost and human response. [Local API](eval/README.md) |
| [ROI simulator](https://jeffery60201-sys.github.io/hovlem-agent-os/studio/#roi) | Change volume, labor, error costs or subscriptions. If monthly benefit is nonpositive, the tool reports no payback. |

## System architecture

Trade Studio shares [quote math](engine.js), [revision fixtures](case/review.js) and the [sales pipeline](pipeline.js) with the original tools. The [domain layer](studio/model.js) validates inputs and clears dependent approvals. The [browser UI](studio/ui.js) previews local files, records changes and exports each stage or the complete case. Imported JSON restores inputs only. The [local workbench](workbench/README.md#english) adds SQLite, role checks, OCR, an ERP HTTP simulator and optional local model ranking. These services run separately from GitHub Pages.

## Test results and business impact

See [repeatable checks and observed failures](VERIFICATION.md). The original evaluation set scores **5/6** on a passage-match rubric. One packaging synonym is missed. Reviewing the miss shows when a person needs to verify a source. The sourcing example exposes the cost of excess inventory and excluded revisions. No customer savings, conversion, revenue or deployment claims are made.

## Limitations and next steps

The three retailer pages are dated reference points. They do not measure market size or demand. The 5% combined rate is a **user-defined stress input** with no assigned tariff classification. [USITC HTS](https://hts.usitc.gov/) is a lookup starting point. Confirm origin, entry date, classification, additions, valuation and exclusions before real use. When changing trade terms, re-enter consistent quotes. The calculator cannot infer included services or insurance. The case assumes one full shipment. Images are for visual review only.

A first pilot would compare revision mistakes, false holds and handling time on an authorized sample. The [carton exercise](cartons/README.md) checks pack sizes separately. Next steps include applying those checks to the main quote workflow, split shipments, blind retrieval evaluation and an authenticated approval history. Commercial source, buyer lists, credentials and private designs stay outside this repository.

## Offline use and independent checks

[Download the source ZIP](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip), extract it and open **studio/index.html**. Use **匯出全部** before refreshing. The older single-file release below covers quotes and BD only. With Node.js 24, recompute a full Studio export independently. The CLI ignores stored totals and approvals. Exit codes 0, 1 and 2 mean calculated, invalid and held.

```sh
node studio/recheck.js < DEMO-Harbor.json
docker build -t hovlem-review .
docker run --rm -i --read-only --network none hovlem-review < DEMO-Harbor.json
```

These examples use a POSIX shell. In PowerShell use `Get-Content -Raw -Encoding UTF8 DEMO-Harbor.json | node studio/recheck.js` with UTF-8 output. The container includes only the offline checker and its dependencies. Docker runtime status is listed in the verification report.

## More exercises and the original tools

[Order review](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/) · [Factory checks](https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/) · [Original quote revisions](https://jeffery60201-sys.github.io/hovlem-agent-os/case/#3-3) · [Local workbench](workbench/README.md#english)

### Can you catch a $6 order discrepancy?

The buyer ordered 300 parts at $5.20 and 200 at $4.90. A draft puts 20 pieces on the wrong line. The count still matches, but the cost changes. [Open PO-782](https://jeffery60201-sys.github.io/hovlem-agent-os/demo/) and try submitting it. Correct the mix, switch reviewers and send the order twice. Inventory should change only once.

The browser exercise uses fictional data, prefilled lines, local SOP retrieval and simulated roles. No sign-in or installation is needed. [See the acceptance checks](demo/README.md) or open a [dimension outside tolerance](https://jeffery60201-sys.github.io/hovlem-agent-os/industrial/#2-2).

## Run the local workbench with PDF recognition

[Download the source ZIP](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip), extract it and use Node.js 24 or later. Run **Start-HOVLEM.cmd** on Windows or run the following from the project root.

```sh
node workbench/server.js
```

Open the printed local address. Choose **用範例訂單開始** to enter an isolated demo, then **辨識範例 PDF** for real OCR with a supported engine. The interface is in Traditional Chinese. The default text exercise needs no packages, cloud account or paid API.

| Workflow | What you can verify |
| --- | --- |
| [Purchase order OCR](workbench/ocr/) | Extract two items from a [sample PDF](workbench/ocr/sample-po.pdf), reconcile the $2,540 total and correct the draft before review. |
| [SOP retrieval](workbench/assist/) | Search uploaded text with BM25, review the original passage and line reference, and get an explicit no-evidence response. |
| [Quote assistant](workbench/assist/quote.js) | A 400-piece estimate uses the 300 and 500 price breaks. A different revision triggers a request for new pricing. |
| [Two-person review](workbench/core/) | Create separate companies, add members, reject self-approval and trace decisions in SQLite. |
| [ERP HTTP API](workbench/core/erp.js) | Approved orders reduce stock once. A failed line rolls back the full transaction. |

**Deployment boundary.** The server binds to loopback. Static demos run on GitHub Pages. The workbench requires a local Node process and uses a simulated ERP. Optional local Ollama ranks passages and follow-up questions. Prices come from deterministic calculations. Use synthetic data only.

## Product case studies

**[Manufacturing cases · Four decisions before release](industrial/README.md)** · [繁中操作與驗收](industrial/README.zh-TW.md)

[![P-20 plate revision: a wider hole with a tighter tolerance](industrial/revisions.svg)](industrial/README.md)

Review a drawing change, check inspection readings, reconcile an order and retrieve a current procedure. All four exercises use synthetic records and run locally.

**[Product case · When a buyer changes the spec](case/README.md)** — Follow a 1,200-unit order through a revision. See why two older quotes drop out and how a five-day change affects the decision. [繁中案例](case/README.zh-TW.md)

[**Open the BD desk**](https://jeffery60201-sys.github.io/hovlem-agent-os/#bd) · [Compare quotes](https://jeffery60201-sys.github.io/hovlem-agent-os/) · [Download the offline HTML](https://github.com/jeffery60201-sys/hovlem-agent-os/releases/download/v0.2.0/HOVLEM-Agent-OS.html) · [v0.2.0 release notes](https://github.com/jeffery60201-sys/hovlem-agent-os/releases/tag/v0.2.0)

Track buyer conversations, decide who to contact today and compare supplier costs for a specific deal. The bilingual browser app handles both workflows. The Node.js CLI handles quotes only.

[繁體中文使用說明](README.zh-TW.md) · [Quote example](example.json) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

## From first contact to a quote

1. Open **BD** in the browser. Try the five fictional deals first. Filter for overdue and today's follow-ups to see who needs a response.
2. Select **Orchard & Wick** at the RFQ stage. Open its supplier comparison, change the delivery window and choose **Save to deal**. For a new request, choose **Start comparison** and enter supplier quotes.
3. Use **Buyer research** to prepare a research prompt or **English draft** to edit an email or short message for the current stage. Check the details before copying. The app never sends messages or calls an AI service.
4. After contacting the buyer, choose **Log follow-up**. Record the outcome, stage, next action and due date. Won and lost deals no longer appear as due.
5. Switch to your separate personal list and choose **Add a lead** to start your own pipeline.

The eight stage codes are `lead`, `contacted`, `qualified`, `rfq`, `quoted`, `negotiating`, `won` and `lost`. RFQ means request for quotation.

### Bring your list and keep a backup

- Under **Data**, download the CSV template, replace the example row and import a UTF-8 CSV or TSV. Include `company`. Use `YYYY-MM-DD` for follow-up dates and plain USD numbers for amounts. A missing date on an active import defaults to today.
- Imports skip matching company and product pairs, ignoring case and surrounding spaces. Use different products for separate opportunities at one company. The limit is 1,000 deals.
- **BD JSON** preserves follow-up history and linked supplier costs. **BD CSV** contains list fields only. Use the JSON backup to move between browsers or restore your work.
- Browser storage is optional. If enabled, personal records are stored in plain text in that browser and can be read by other pages on the same origin. Keep private backups, especially before clearing site data. The app never uploads your records.

## Compare quotes

The default screen compares up to 12 suppliers. Open the downloaded HTML in a modern browser, or [download the source ZIP](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip), extract it and open **index.html** alongside its CSS and JavaScript files. Switch languages in the header. The offline app needs no account, installation or API key.

1. Change **Days to delivery** from **45** to **50**. The lowest qualifying supplier changes and the total drops by **$500**. At **33** days, none of the quotes qualifies.
2. Replace the example with comparable USD quotes. **Save JSON** keeps one quote project, **Open JSON** restores it and **Export CSV** creates a spreadsheet comparison. Save standalone changes before leaving.

### Why a cheaper unit price can cost more

The sample uses fictional suppliers for **1,200 LED lanterns** with a 45-day delivery window.

| Supplier | Unit quote | Actual order | Freight + setup | Spend | Arrival | Result |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Cedar Works | $4.80 | 1,200 | $660 | **$6,420** | Day 37 | Lowest on time |
| Pine Studio | $4.55 | 1,500 | $550 | $7,375 | Day 34 | 300 extra units |
| Moss Supply | $4.35 | 1,200 | $700 | $5,920 | Day 50 | 5 days late |

The minimum at Pine Studio raises the order value by $955 versus Cedar Works. If the deadline can move by five days, check whether Moss Supply can commit to day 50 in writing.

### How it works

- Order quantity is the larger of requested units and MOQ. No carton multiples are inferred.
- Spend equals ordered units times price, rounded half up to cents, plus total freight and one-time setup. Cost per unit uses the actual order size.
- Lead time and transit are consecutive calendar days. Delivery on the deadline qualifies. Lowest on-time spend wins. Ties use the first quote in input order. Spread means highest minus lowest on-time spend.
- Use the same currency, destination and trade terms across quotes. Reconfirm freight and pricing if quantities change. Duties, taxes, quality checks and other unentered costs are outside this estimate.

### Optional AI review

**AI review prompt** creates a text prompt for ChatGPT, Codex or another assistant. It asks for a risk review and an English supplier follow-up for human review. The browser masks project and supplier names and replaces IDs by default. Check the remaining quantities, prices and timing before copying. There is no built-in model call, supplier outreach or order placement.

**Keep data private.** JSON, CSV and CLI briefs retain names. Keep your files out of public issues, commits and shared folders. The included example is fictional.

## Quote CLI and offline build

Use Node.js 24 or newer for the complete test suite. No npm packages are required. From the repository root run

```sh
node cli.js example.json
node cli.js --format json example.json
node cli.js --format csv example.json
node cli.js --format brief --lang zh example.json
node --test
node bundle.js
```

The CLI accepts a UTF-8 JSON file or standard input (up to 128 KiB). Use `--help` for options. JSON results contain `rows`, `bestId` and `spread`. Match each row to a supplier by ID. An unavailable winner or spread is `null`. Invalid input exits with status 1 and a message on stderr.

The last command builds **dist/HOVLEM-Agent-OS.html**, a portable HTML file with inline styles, scripts and a content security policy. Open it locally or copy it to another computer. Rebuild after changing the source.

### Project format

See [example.json](example.json) for a complete project. Use numbers for numeric fields.

| Field | Meaning and allowed values |
| --- | --- |
| `title`, `quotes[].name` | Product and supplier labels, 1–80 characters each on one line |
| `quantity`, `quotes[].moq` | Requested quantity and minimum order, whole units from 1 to 1,000,000 |
| `deadline`, `quotes[].lead`, `quotes[].transit` | Delivery window, production and transit in whole days from 0 to 3,650 |
| `quotes` | 1–12 alternatives for the same order |
| `quotes[].id` | Unique ID of 1–40 ASCII letters, digits, hyphens or underscores |
| `quotes[].price` | Unit price in USD from 0.0001 to 100,000 with up to 4 decimals |
| `quotes[].freight`, `quotes[].setup` | Per-order charges in USD from 0 to 10,000,000 each with up to 2 decimals |

### Development

[engine.js](engine.js) validates projects and computes the outputs shared by [the UI](app.js) and [the CLI](cli.js). [pipeline.js](pipeline.js) handles BD stages, follow-ups and drafts. [leads-csv.js](leads-csv.js) handles buyer list imports and exports. See [the contribution guide](CONTRIBUTING.md) for checks and ways to help.
