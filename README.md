# HOVLEM Agent OS

[**Try the live demo**](https://jeffery60201-sys.github.io/hovlem-agent-os/) · [Download the offline HTML](https://github.com/jeffery60201-sys/hovlem-agent-os/releases/download/v0.1.0/HOVLEM-Agent-OS.html) · [Release notes](https://github.com/jeffery60201-sys/hovlem-agent-os/releases/tag/v0.1.0)

**Which supplier can meet the deadline at the lowest total cost?** Compare up to 12 quotes in a browser or from a terminal. The first module in this open-source sourcing workbench accounts for minimum orders, one-time charges and days in transit.

[繁體中文使用說明](README.zh-TW.md) · [Example data](example.json) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)

## Try it in a minute

1. [Try the online demo](https://jeffery60201-sys.github.io/hovlem-agent-os/) or [save the standalone HTML](https://github.com/jeffery60201-sys/hovlem-agent-os/releases/download/v0.1.0/HOVLEM-Agent-OS.html) and open it locally. To run directly from source, [download the source ZIP](https://github.com/jeffery60201-sys/hovlem-agent-os/archive/refs/heads/main.zip), extract it and open **index.html** in a modern browser. Keep the adjacent CSS and JavaScript files together.
2. Change **Days to delivery** from **45** to **50**. The lowest qualifying supplier changes and the total drops by **$500**. At **33** days, none of the quotes qualifies.
3. Replace the example with your own comparable USD quotes. Use **Save JSON** to keep a working copy outside the repository. **Open JSON** restores it. **Export CSV** creates a comparison for spreadsheet review.

No installation, network requests, API keys or accounts are required for the local app. Switch between English and Traditional Chinese in the header. There is no autosave. The online demo loads static files from GitHub Pages. Quote calculations run in the browser.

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

## Terminal and automation

Use Node.js 20 or newer. No packages to install. From the repository root run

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

[engine.js](engine.js) validates projects and computes the outputs shared by [the UI](app.js) and [the CLI](cli.js). The browser's built-in example mirrors the JSON fixture so opening a file works without a server. See [the contribution guide](CONTRIBUTING.md) for checks and ways to help.
