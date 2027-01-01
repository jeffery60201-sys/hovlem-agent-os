// SPDX-License-Identifier: MIT
// Optional acceptance check with playwright installed and CHROME_PATH set.
'use strict'
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const path = require('node:path')
const fs = require('node:fs/promises')

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true })
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await context.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (url.origin !== 'https://local.invalid') return route.abort()
      if (['/vendors.js', '/vendors.css'].includes(url.pathname)) return route.fulfill({ path: path.join(__dirname, url.pathname.slice(1)) })
      return route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><meta charset="utf-8"><link rel="stylesheet" href="vendors.css"><main></main><script src="vendors.js"></script>' })
    })
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    page.on('pageerror', err => { throw err })
    page.on('dialog', d => d.accept())
    async function open(p, en = true) {
      await p.goto('https://local.invalid/')
      await p.evaluate(en => VisitVendors.mount(document.querySelector('main'), { en,
        board: () => ({ date: '2026-01-01', asOf: '2026-02-02', site: 'hidden', items: [{ state: 'open', notes: 'hidden' }] }) }), en)
    }
    const click = action => page.locator('[data-action="' + action + '"]').click()
    async function save(action, fields) {
      await click(action)
      for (const [name, val] of Object.entries(fields)) {
        const f = page.locator('[name="' + name + '"]')
        if (await f.evaluate(e => e.tagName === 'SELECT')) await f.selectOption(val)
        else await f.fill(val)
      }
      await page.locator('[type=submit]').click()
      await page.locator('[data-action=edit]').waitFor()
    }
    await open(page)
    await click('demo')
    assert.match(await page.locator('.vendor-score').textContent(), /80.8/)
    await click('demo')
    assert.equal(await page.locator('.vendor-list').count(), 0)
    await save('add', { name: '<img src=x>', skus: 'QA-01, QA-02' })
    assert.equal(await page.locator('img').count(), 0)
    const stale = await context.newPage()
    await open(stale)
    const date = '2026-01-12'
    await save('quote', { date, currency: 'usd', price: '2.5', terms: 'FOB' })
    await save('quote', { date, currency: 'USD', price: '2.1', terms: 'FOB 500' })
    await save('delivery', { date, planned: date })
    await save('inspection', { date, inspected: '20', defective: '2' })
    await save('sample', { date, attempts: '2', passed: '1' })
    await save('complaint', { date, detail: 'Box' })
    await save('improvement', { date, detail: 'Fixed', closed: 'closed' })
    await save('visit', {})
    await save('weights', { w0: '0' })
    await open(page, false)
    assert.match(await page.locator('.vendor-score').textContent(), /80\.0/)
    assert.equal(await page.locator('.vendor-history>div').count(), 8)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    await stale.locator('[data-action=edit]').click()
    await stale.locator('[type=submit]').click()
    await stale.locator('.vendor-bad').waitFor()
    const download = page.waitForEvent('download')
    await click('export')
    const backup = await fs.readFile(await (await download).path())
    assert.ok(!backup.toString().includes('hidden'))
    const upload = buffer => page.locator('input[type=file]').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer })
    await upload(Buffer.from('{}'))
    await page.locator('.vendor-bad').waitFor()
    await save('edit', { name: 'Supplier B' })
    await upload(backup)
    await page.locator('[data-action=undo]').waitFor()
    assert.match(await page.locator('.vendor-list').textContent(), /<img/)
    await click('undo')
    await page.locator('[data-action=undo]').waitFor({ state: 'detached' })
    await open(page)
    assert.match(await page.locator('.vendor-list').textContent(), /Supplier B/)
    await page.locator('[type=search]').fill('qa-02')
    assert.equal(await page.locator('.vendor-list button').count(), 1)
    console.log('Supplier browser checks passed')
  } finally { await browser.close() }
}
run().catch(err => { console.error(err); process.exitCode = 1 })
