# Contributing to HOVLEM Agent OS

Try a different follow-up date on a fictional deal or change a sample quote’s delivery window. If a result is confusing, open a GitHub issue with the smallest **fictional** project you can make, the expected result, the actual result and your browser or Node.js version. English and Traditional Chinese are welcome.

Do not include real quotes, contact information, customer names, secrets or screenshots of private data. For sensitive security reports, use GitHub's private vulnerability reporting if enabled. Otherwise ask for a private reporting channel without publishing the details.

## Before a pull request

1. Work on one change at a time. Use Node.js 20 or newer. There are no package dependencies.
2. Add regression tests alongside the affected module. Use `pipeline.js` for deal logic, `leads-csv.js` for buyer files and `engine.js` for quote calculations. Keep quote results consistent across the browser and CLI. Update English and Traditional Chinese together.
3. Run `node --test` and `node bundle.js`. The generated file belongs in the ignored `dist/` directory.
4. Open both `index.html` and the standalone build. Check the 45-, 50- and 33-day sample scenarios. Switch languages. Verify that a masked prompt does not include the product, original IDs or supplier names. Save a fictional project, reopen it and compare the results.
5. In **BD**, use fictional data only. Log a follow-up, check the overdue and today filters, then confirm closed deals have no reminders. Open Orchard & Wick’s comparison and use **Save to deal**. Restore a JSON backup and check both history and supplier costs. Import the same CSV twice and confirm duplicates are skipped. Check that private notes and supplier costs stay out of buyer drafts.
6. Inspect the diff for accidental data and generated artifacts. Describe the user problem, what changed and how you tested it.

Potential improvements include carton multiples, sensitivity to freight changes and an accessible print view. Start by discussing the intended behavior with a reproducible example.
