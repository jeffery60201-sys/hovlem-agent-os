// SPDX-License-Identifier: MIT
// Run with Node and Playwright. Set CHROME_PATH to use a local Chromium executable.
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const {restore, summarize} = require('./timing.js');

async function exportStudy(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.click('.timing [data-export]')
  ]);
  assert.match(download.suggestedFilename(), /^hovlem-(trial|real)-\d+\.json$/);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  await download.delete();
  return {bytes, study: restore(bytes.toString('utf8'))};
}

async function checkWidth(page) {
  for (const selector of ['#p0box', '.timing']) {
    const extra = await page.locator(selector).evaluate(el => el.scrollWidth - el.clientWidth);
    assert.ok(extra <= 1, `${selector} overflows horizontally by ${extra}px`);
  }
}

async function verify(browser, en, width) {
  // One ephemeral context per language. All observations here are synthetic.
  const context = await browser.newContext({
    viewport: {width, height: 800}, acceptDownloads: true, serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(7000);
  try {
    const url = pathToFileURL(path.join(__dirname, 'index.html'));
    url.search = '?tool=timing' + (en ? '&lang=en' : '');
    await page.goto(url.href);
    const panel = page.locator('#p0box .timing');
    const ui = selector => panel.locator(selector);
    const field = name => ui(`[name="${name}"]`);
    const text = selector => ui(selector).innerText();
    const mode = ui('[data-mode]');
    const id = ui('[data-case]');
    await panel.waitFor();
    assert.equal(await panel.getAttribute('lang'), en ? 'en' : 'zh-TW');
    assert.equal(await mode.inputValue(), 'trial');
    assert.match(await text('[data-summary]'), en ? /Untested/ : /未測/);
    await checkWidth(page);
    await mode.selectOption('real');
    await ui('[data-start=human]').click();
    await page.click('#p0close');
    await page.locator('#timingBadge').waitFor({state: 'visible'});
    await page.waitForTimeout(250);
    await page.click('#openPromise');
    await page.locator('#p0box[open]').waitFor();
    assert.equal(await page.evaluate(() => window.VisitTiming.active()), 'human');
    await page.click('#p0close');
    await page.click('#openTiming');
    await ui('[data-pause]').click();
    assert.equal(await page.evaluate(() => window.VisitTiming.active()), null);
    assert.ok(Number(await field('human').inputValue()) >= 0.2);
    await field('wage').fill('3600');
    for (let i = 1; i <= 10; i++) {
      assert.equal(await id.inputValue(), String(i));
      const first = await ui('[data-start]').first().getAttribute('data-start');
      assert.equal(first, i % 2 ? 'human' : 'ai');
      const row = {human: i === 1 ? 10 : 20, ai: i === 1 ? 13 : 8, review: 2, corrections: 1, api: 1};
      for (const [key, value] of Object.entries(row)) await field(key).fill(String(value));
      if (i === 1) {
        assert.match(await text('[data-summary]'), /-50%/);
        await field('review').fill('-1');
        assert.ok(await ui('[data-export]').isDisabled());
        assert.doesNotMatch(await text('[data-summary]'), /-50%/);
        await field('review').fill('2');
        await field('aiMajor').fill('1');
      }
      await ui('[data-verified]').click();
      await ui('[data-save]').click();
    }
    assert.match(await text('[data-summary]'), /44\.737%/);
    await ui('summary').click();
    await checkWidth(page);
    const {bytes, study} = await exportStudy(page);
    assert.equal(study.mode, 'real');
    const a = summarize(study);
    assert.equal(a.pairs, 10);
    assert.equal(a.assessed, 10);
    assert.equal(a.saved, 85);
    assert.equal(a.net, 75);
    assert.equal(a.medianHuman, 20);
    assert.equal(a.medianAssisted, 10);
    assert.equal(a.counts.aiMajor, 1);
    assert.equal(a.counts.corrections, 10);
    const events = study.cases[0].events;
    assert.ok(events.some(e => e.kind === 'check' && e.phase === 'human'), 'Missing check action');
    await mode.selectOption('trial');
    assert.equal(await field('human').inputValue(), '');
    assert.equal(summarize((await exportStudy(page)).study).pairs, 0);
    const upload = buffer => ui('[data-file]').setInputFiles({
      name: 'synthetic.json', mimeType: 'application/json', buffer
    });
    const failure = () => ui('[data-message]').filter({hasText: en ? /valid JSON/ : /無法還原/}).waitFor();
    await upload(bytes);
    await failure();
    assert.equal(await mode.inputValue(), 'trial');
    await mode.selectOption('real');
    await id.selectOption('1');
    await field('human').fill('35');
    study.cases[1].id = 1;
    await upload(Buffer.from(JSON.stringify(study)));
    await failure();
    assert.equal(await field('human').inputValue(), '35');
    page.once('dialog', dialog => dialog.accept());
    await upload(bytes);
    await ui('[data-message]').filter({hasText: en ? /Study restored/ : /已還原/}).waitFor();
    assert.equal(await field('human').inputValue(), '10');
    assert.match(await text('[data-summary]'), /44\.737%/);
    await checkWidth(page);
    assert.deepEqual(errors, []);
    console.log(`timing ${en ? 'en' : 'zh-TW'} ${width}px: 10 synthetic pairs, timer, log, isolation and restore passed`);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_PATH || undefined});
  try {
    await verify(browser, false, 320);
    await verify(browser, true, 880);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
