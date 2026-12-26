# Contributing to HOVLEM Agent OS

Try the sample with a different delivery window or minimum order. If a result is confusing, open a GitHub issue with the smallest **fictional** project you can make, the expected result, the actual result and your browser or Node.js version. English and Traditional Chinese are welcome.

Do not include real quotes, contact information, customer names, secrets or screenshots of private data. For sensitive security reports, use GitHub's private vulnerability reporting if enabled. Otherwise ask for a private reporting channel without publishing the details.

## Before a pull request

1. Work on one change at a time. Use Node.js 20 or newer. There are no package dependencies.
2. Put calculation changes in `engine.js` and add a regression case in `engine.test.js`. Keep browser and CLI results consistent. Keep both languages in sync for changes to interface text.
3. Run `node --test` and `node bundle.js`. The generated file belongs in the ignored `dist/` directory.
4. Open both `index.html` and the standalone build. Check the 45-, 50- and 33-day sample scenarios. Switch languages. Verify that a masked prompt does not include the product, original IDs or supplier names. Save a fictional project, reopen it and compare the results.
5. Inspect the diff for accidental data and generated artifacts. Describe the user problem, what changed and how you tested it.

Potential improvements include carton multiples, sensitivity to freight changes and an accessible print view. Start by discussing the intended behavior with a reproducible example.
