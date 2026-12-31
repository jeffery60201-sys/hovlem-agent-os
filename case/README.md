# When a buyer changes the spec, which quotes still apply?

[繁體中文完整案例](README.zh-TW.md) · [Decision rules](review.js) · [Tests](review.test.js) · [Agent OS](../README.md)

A buyer needs 1,200 lanterns in 45 days. Three suppliers have quoted a single LED. The buyer now wants two LEDs under the same item number. A spreadsheet sorted by price can leave an obsolete quote at the top.

I used my experience coordinating U.S. seasonal products to design a small review step for sales and sourcing. Each supplier response carries its own revision. Old prices remain visible for context, but only current offers that meet the deadline can qualify. The example runs locally with fictional data.

## Try it in a minute

Compare [one revised quote](https://jeffery60201-sys.github.io/hovlem-agent-os/case/#3-3) with [all three](https://jeffery60201-sys.github.io/hovlem-agent-os/case/#4-3) at the same 50-day deadline. **複製情境連結** shares only the selected scenario and deadline. The recipient starts with a fresh review.

Download and extract the full repository, then open [case/index.html](index.html) in a browser. The interface is in Traditional Chinese. Choose the four numbered scenarios in order. No credentials or external services are required.

| Scenario | Expected result |
| --- | --- |
| 1. Original, 45 days | Cedar costs $6,420. Pine requires 300 extra units and Moss arrives five days late. |
| 2. New spec, old offers | Previous review clears. Request pricing for Rev B. |
| 3. One revised offer, 50 days | Cedar at $6,660 is the only current offer. The $5,920 Moss quote is for Rev A. |
| 4. All revised offers, 50 days | Moss at $6,160 is $500 below the comparable Cedar offer with no time buffer. |
| 4. All revised offers, 33 days | None qualifies. Ask about timing before making any commitment. |

For illustration, each new quote adds $0.20 per lantern. Dollar differences are scenario outputs. No customer savings have been measured.

## How the work fits together

- [HOVLEM Studio](https://www.hovlem.com/#studio) explores product specifications and prepares RFQs. The web preview and Windows workflow use different workbooks for training and supplier replies.
- [Agent OS](../README.md) links buyer follow-ups to quote comparisons. This standalone case reuses the [calculation engine](../engine.js) and adds revision checks. It never changes a deal. The supplier question is a template, and review never places an order.
- The private HOVLEM trade workspace tracks product selection, sourcing, sampling, quotes, purchase orders, shipments, invoices and payments. A mock-model test verifies that a suggestion cannot approve a record. A separate simulated settlement rejects a payment above the outstanding balance. These tests and the private implementation are outside this repository.

## Product acceptance

The critical test is a mixed set of revisions. If an outdated offer wins, capture the requested spec, revisions, deadline and expected result using fictional data. After a fix, repeat the partial-return, complete-return and late-delivery scenarios. Check that changing a constraint invalidates the review.

For a proposed SaaS pilot, give a salesperson and a sourcing specialist one shared RFQ with version history, role-based review and a record of changes. Demonstrate the LED change, then let them handle a packaging change independently. Compare missed revisions, false blocks, median handling time and repeat use on the next eligible request. Customer adoption and subscription revenue remain unverified.

Run `node --test case/review.test.js` from the repository root to execute the eight case tests, or `node --test` for the complete public suite. Use Node.js 24 or newer.
