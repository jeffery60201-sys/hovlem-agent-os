// SPDX-License-Identifier: MIT
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.VisitVendors = api
})(globalThis, function () {
  'use strict'

  const MAX_BYTES = 4 * 1024 * 1024
  const schema = 'hovlem-vendors/1'
  const blank = () => ({ schema, weights: [1, 1, 1, 1], suppliers: [] })
  const kinds = {
    quote: ['sku', 'currency', 'price', 'terms'],
    delivery: ['sku', 'planned'],
    inspection: ['sku', 'inspected', 'defective'],
    complaint: ['sku', 'detail'],
    improvement: ['complaint', 'detail', 'closed'],
    sample: ['sku', 'attempts', 'passed'],
    visit: ['asOf', 'pending', 'open', 'closed', 'excluded']
  }
  function check(ok) {
    if (!ok) throw new Error('invalid')
  }
  function exact(obj, keys) {
    check(obj && Object.getPrototypeOf(obj) === Object.prototype &&
      Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k)))
  }
  function string(s, max) {
    check(typeof s === 'string' && s.trim() === s && s.length > 0 && s.length <= max && !/[\u0000-\u001f\u007f]/.test(s))
  }
  function day(s) {
    check(typeof s === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
      Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s)
  }
  function integer(n, min = 0, max = 1e9) {
    check(Number.isSafeInteger(n) && n >= min && n <= max)
  }
  function validate(data) {
    exact(data, ['schema', 'weights', 'suppliers'])
    check(data.schema === schema && Array.isArray(data.weights) && data.weights.length === 4)
    data.weights.forEach(n => integer(n, 0, 100))
    check(data.weights.some(Boolean) && Array.isArray(data.suppliers))
    const names = new Set()
    for (const v of data.suppliers) {
      exact(v, ['name', 'skus', 'log'])
      string(v.name, 100)
      check(!names.has(v.name.toLowerCase()))
      names.add(v.name.toLowerCase())
      check(Array.isArray(v.skus) && v.skus.length && Array.isArray(v.log))
      const codes = new Set()
      for (const sku of v.skus) {
        string(sku, 64)
        check(!/[,，]/.test(sku) && !codes.has(sku.toLowerCase()))
        codes.add(sku.toLowerCase())
      }
      const mapped = new Set(v.skus)
      const issues = new Map()
      for (let i = 0; i < v.log.length; i++) {
        const e = v.log[i]
        check(e && typeof e.kind === 'string' && Object.hasOwn(kinds, e.kind))
        exact(e, ['kind', 'date', ...kinds[e.kind]])
        day(e.date)
        if (Object.hasOwn(e, 'sku')) check(mapped.has(e.sku))
        switch (e.kind) {
          case 'quote':
            check(typeof e.currency === 'string' && /^[A-Z]{3}$/.test(e.currency))
            check(typeof e.price === 'number' && e.price > 0 && e.price <= 1e12)
            string(e.terms, 300)
            break
          case 'delivery': day(e.planned); break
          case 'inspection':
            integer(e.inspected, 1)
            integer(e.defective, 0, e.inspected)
            break
          case 'complaint':
            string(e.detail, 300)
            issues.set(i, e.date)
            break
          case 'improvement':
            string(e.detail, 300)
            integer(e.complaint)
            check(typeof e.closed === 'boolean' && issues.has(e.complaint) && e.date >= issues.get(e.complaint))
            if (e.closed) issues.delete(e.complaint)
            else issues.set(e.complaint, e.date)
            break
          case 'sample':
            integer(e.attempts, 1)
            integer(e.passed, 0, e.attempts)
            break
          case 'visit':
            day(e.asOf)
            for (const k of ['pending', 'open', 'closed', 'excluded']) integer(e[k])
            break
        }
      }
    }
    check(new TextEncoder().encode(JSON.stringify(data)).length <= MAX_BYTES)
    return data
  }
  function parseBackup(text) {
    check(typeof text === 'string' && new TextEncoder().encode(text).length <= MAX_BYTES)
    return validate(JSON.parse(text))
  }

  // Never copy site names, item IDs, notes, attachments or free-form fields.
  function snapshot(board) {
    check(board && Array.isArray(board.items))
    day(board.date)
    day(board.asOf)
    const e = { kind: 'visit', date: board.date, asOf: board.asOf, pending: 0, open: 0, closed: 0, excluded: 0 }
    for (const item of board.items) {
      check(['pending', 'open', 'closed', 'excluded'].includes(item.state))
      e[item.state]++
    }
    return e
  }

  function score(log, weights) {
    const rates = [[0, 0], [0, 0], [0, 0], [0, 0]]
    for (const e of log) {
      if (e.kind === 'delivery') { rates[0][1]++; if (e.date <= e.planned) rates[0][0]++ }
      if (e.kind === 'inspection') { rates[1][1] += e.inspected; rates[1][0] += e.inspected - e.defective }
      if (e.kind === 'complaint') rates[2][1]++
      if (e.kind === 'improvement' && e.closed) rates[2][0]++
      if (e.kind === 'sample') { rates[3][1] += e.attempts; rates[3][0] += e.passed }
    }
    let total = 0, used = 0
    rates.forEach(([n, d], i) => {
      if (d) { total += n / d * weights[i]; used += weights[i] }
    })
    return { rates, used, value: used ? Number((100 * total / used).toFixed(10)) : null }
  }
  const ordered = log => log.map((event, index) => ({ event, index }))
    .sort((a, b) => (b.event.asOf || b.event.date).localeCompare(a.event.asOf || a.event.date) || b.index - a.index)

  // One atomic document per origin. Compare revisions inside the same IDB
  // transaction as the write so an older tab cannot overwrite a newer one.
  function transact(next, expected) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('hovlem-visit-vendors', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('records')
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('blocked'))
      request.onsuccess = () => {
        const db = request.result
        let row, error
        try {
          const tx = db.transaction('records', next ? 'readwrite' : 'readonly')
          const records = tx.objectStore('records')
          const read = records.get('current')
          tx.oncomplete = () => resolve(row)
          tx.onabort = () => reject(error || tx.error)
          read.onsuccess = () => {
            try {
              row = read.result === undefined ? { version: 0, data: blank() } : read.result
              integer(row.version, 0, Number.MAX_SAFE_INTEGER)
              validate(row.data)
              if (next) {
                if (expected !== row.version) throw new Error('conflict')
                row = { version: expected + 1, data: validate(next) }
                records.put(row, 'current')
              }
            } catch (err) {
              error = err
              tx.abort()
            }
          }
        } catch (err) { reject(err) } finally { db.close() }
      }
    })
  }
  function demoData() {
    const sku = 'DEMO-08'
    const log = [
      { kind: 'quote', date: '2025-05-01', sku, price: 4.1, currency: 'USD', terms: 'FOB · MOQ 500' },
      { kind: 'quote', date: '2025-05-10', sku, price: 3.8, currency: 'USD', terms: 'FOB · MOQ 800' },
      { kind: 'sample', date: '2025-05-20', sku, attempts: 4, passed: 3 },
      { kind: 'delivery', date: '2025-06-09', sku, planned: '2025-06-10' },
      { kind: 'delivery', date: '2025-06-17', sku, planned: '2025-06-15' },
      { kind: 'inspection', date: '2025-06-17', sku, inspected: 200, defective: 4 },
      { kind: 'complaint', date: '2025-06-18', sku, detail: 'Packaging / 包裝' },
      { kind: 'improvement', date: '2025-06-20', complaint: 6, detail: 'Reinforced / 加固', closed: true }
    ]
    return { ...blank(), suppliers: [{ name: 'DEMO · 01', skus: [sku], log }] }
  }


  async function mount(container, { en = false, board = () => null } = {}) {
    const t = (zh, english) => en ? english : zh
    const title = {
      quote: t('報價', 'Quote'), delivery: t('交貨', 'Delivery'), inspection: t('檢驗', 'Inspection'),
      complaint: t('客訴', 'Complaint'), improvement: t('改善', 'Action'), sample: t('打樣', 'Samples'),
      visit: t('訪廠快照', 'Visit snapshot'), edit: t('編輯', 'Edit'), add: t('新增供應商', 'Add supplier'),
      weights: t('評分權重', 'Weights')
    }
    const metrics = [t('準時交貨', 'On time'), t('檢驗合格', 'Conforming'), t('客訴結案', 'Resolved'), t('打樣通過', 'Passed samples')]
    const el = (tag, text, cls) => {
      const node = document.createElement(tag)
      if (text != null) node.textContent = text
      if (cls) node.className = 'vendor-' + cls
      return node
    }
    function button(action, label, handler, cls) {
      const b = el('button', label, cls)
      b.type = 'button'
      b.dataset.action = action
      b.addEventListener('click', handler)
      return b
    }
    const root = el('section')
    root.id = 'vendors'
    const notice = el('div', t('載入中…', 'Loading…'), 'notice')
    notice.setAttribute('role', 'status')
    const main = el('div')
    root.append(notice, main)
    container.replaceChildren(root)
    let saved, demo, undo, selected = 0, filter = '', view = '', busy = false
    const data = () => demo || saved.data
    const active = () => data().suppliers[selected]
    const unavailable = t('無法存取本機資料庫。請檢查瀏覽器儲存權限或剩餘空間。', 'Storage unavailable. Check browser permissions and free space.')
    const flash = (msg, bad = false) => {
      notice.textContent = msg
      notice.classList.toggle('vendor-bad', bad)
    }
    async function commit(next, index = selected, restore = false) {
      if (busy) return
      busy = true
      main.inert = true
      try {
        validate(next)
        if (demo) demo = next
        else {
          const before = saved.data
          saved = await transact(next, saved.version)
          undo = restore ? before : null
        }
        selected = index
        filter = view = ''
        render()
        flash(demo ? t('已更新範例', 'Demo updated') : t('已儲存於此瀏覽器', 'Saved in this browser'))
      } catch (err) {
        flash(err?.message === 'conflict' ? t('其他分頁已更新，請重新開啟。', 'Another tab saved changes. Reopen to refresh.') :
          err?.message === 'invalid' ? t('請檢查是否重複、移除已使用的 SKU、日期或數量有誤，或檔案超過 4 MiB。', 'Check duplicates, referenced SKUs, dates, totals and the 4 MiB limit.') : unavailable, true)
      } finally { main.inert = busy = false }
    }
    const copy = () => structuredClone(data())
    function download() {
      const a = el('a')
      a.download = 'hovlem-vendors-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data())], { type: 'application/json' }))
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    }
    async function load(file) {
      if (!file || demo || busy) return
      const before = saved
      try {
        check(file.size <= MAX_BYTES)
        const next = parseBackup(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()))
        if (demo || before !== saved || !container.contains(root)) return
        if (confirm(t('將以備份取代目前全部資料與權重。供應商數量 ', 'Replace all suppliers and weights from backup? Supplier count ') +
          saved.data.suppliers.length + ' → ' + next.suppliers.length +
          t('。下次儲存或關閉前可復原。', '. Undo available until the next save or close.'))) await commit(next, 0, true)
      } catch { flash(t('備份格式錯誤或超過 4 MiB，未變更資料。', 'Invalid backup or over 4 MiB. Data unchanged.'), true) }
    }
    function describe(e) {
      switch (e.kind) {
        case 'quote': return [e.currency, e.price, '·', e.terms].join(' ')
        case 'delivery': return t('預定 ', 'Planned ') + e.planned + ' → ' + e.date + (e.date <= e.planned ? t(' 準時', ' On time') : t(' 延遲', ' Late'))
        case 'inspection': return t('不良件數 ', 'Defective ') + e.defective + ' / ' + e.inspected
        case 'sample': return t('通過 ', 'Passed ') + e.passed + ' / ' + e.attempts
        case 'complaint': return e.detail
        case 'improvement': return '#' + (e.complaint + 1) + ' · ' + e.detail + (e.closed ? t('（結案）', ' (closed)') : '')
        case 'visit': return [t('訪廠 ', 'Visit ') + e.date, t('待確認 ', 'Pending ') + e.pending,
          t('未結 ', 'Open ') + e.open, t('已結 ', 'Closed ') + e.closed, t('排除 ', 'Excluded ') + e.excluded].join(' · ')
      }
    }
    function editor(kind) {
      flash('')
      const current = active()
      const form = el('form', null, 'form')
      form.autocomplete = 'off'
      const fields = el('div', null, 'fields')
      const actions = el('div', null, 'row')
      const submit = el('button', t('儲存', 'Save'), 'primary')
      submit.type = 'submit'
      actions.append(submit, button('cancel', t('取消', 'Cancel'), () => { flash(''); render() }))
      form.append(el('strong', title[kind] + (['add', 'weights'].includes(kind) ? '' : ' · ' + current.name)), fields, actions)
      main.replaceChildren(form)
      function field(name, label, type = 'text', value = '', max = 300) {
        const wrap = el('label', label)
        const input = el(Array.isArray(type) ? 'select' : 'input')
        input.name = name
        input.required = true
        if (Array.isArray(type)) {
          for (const [key, text] of type) input.add(new Option(text, key))
        } else {
          input.type = type
          input.value = value
          if (type === 'text') input.maxLength = max
          if (type === 'number') {
            input.min = '0'
            input.max = String(max)
          }
        }
        wrap.append(input)
        fields.append(wrap)
        return input
      }
      let event
      if (kind === 'weights') {
        metrics.forEach((m, i) => field('w' + i, m, 'number', data().weights[i], 100))
        fields.append(el('p', t('各項填 0–100 的整數，至少一項大於 0。套用到所有供應商。', 'Use whole weights 0–100, at least one positive. Applies to all suppliers.')))
      } else if (kind === 'add' || kind === 'edit') {
        field('name', t('供應商名稱', 'Supplier name'), 'text', kind === 'edit' ? current.name : '', 100)
        field('skus', t('SKU（用逗號分隔）', 'SKUs (comma separated)'), 'text', kind === 'edit' ? current.skus.join(', ') : '', MAX_BYTES)
        if (kind === 'edit') fields.append(el('p', t('請保留歷程中已使用的 SKU。', 'Keep all SKUs used in history.')))
      } else if (kind === 'visit') {
        try {
          event = snapshot(board())
          fields.append(el('p', event.asOf + ' · ' + describe(event)),
            el('p', t('僅存日期與件數。請確認訪廠資料屬於此供應商。', 'Only dates and counts are saved. Verify this visit belongs to this supplier.')))
        } catch {
          submit.disabled = true
          fields.append(el('p', t('請先完成訪廠日期、統計日期及檢查表。', 'Set visit and reporting dates and prepare the checklist first.')))
        }
      } else {
        if (kind !== 'improvement') field('sku', 'SKU', current.skus.map(s => [s, s]))
        if (kind === 'delivery') field('planned', t('預定交貨日', 'Planned date'), 'date')
        field('date', kind === 'delivery' ? t('實際交貨日', 'Actual date') : t('日期', 'Date'), 'date')
        if (kind === 'quote') {
          const currency = field('currency', t('幣別（3 碼）', 'Currency (3 letters)'), 'text', '', 3)
          currency.pattern = '[A-Za-z]{3}'
          currency.placeholder = 'USD'
          field('price', t('單價', 'Unit price'), 'number', '', 1e12).step = 'any'
          field('terms', t('交易條件', 'Terms'))
        }
        if (kind === 'inspection' || kind === 'sample') {
          const sample = kind === 'sample'
          const total = field(sample ? 'attempts' : 'inspected', sample ? t('打樣次數', 'Attempts') : t('檢驗件數', 'Inspected units'), 'number', '', 1e9)
          total.min = '1'
          const count = field(sample ? 'passed' : 'defective', sample ? t('通過次數', 'Passes') : t('不良件數', 'Defective units'), 'number', '', 1e9)
          total.addEventListener('input', () => { count.max = total.value || '1000000000' })
        }
        if (kind === 'improvement') {
          const done = new Set(current.log.filter(e => e.kind === 'improvement' && e.closed).map(e => e.complaint))
          const options = current.log.flatMap((e, i) => e.kind === 'complaint' && !done.has(i) ? [[i, '#' + (i + 1) + ' ' + e.sku + ' · ' + e.detail]] : [])
          if (!options.length) {
            fields.append(el('p', t('目前沒有未結客訴。', 'No open complaints.')))
            submit.disabled = true
            return
          }
          field('complaint', t('關聯客訴', 'Complaint'), options)
          field('closed', t('狀態', 'Status'), [['open', t('追蹤中', 'Open')], ['closed', t('已確認結案', 'Verified closed')]])
        }
        if (kind === 'complaint' || kind === 'improvement') field('detail', t('摘要', 'Summary'))
      }
      form.addEventListener('submit', ev => {
        ev.preventDefault()
        if (submit.disabled) return
        const row = Object.fromEntries(new FormData(form))
        const next = copy()
        let index = selected
        if (kind === 'weights') next.weights = metrics.map((_, i) => Number(row['w' + i]))
        else if (kind === 'edit' || kind === 'add') {
          if (kind === 'add') index = next.suppliers.length
          next.suppliers[index] = { name: row.name.trim(), skus: row.skus.split(/[,，]/).map(s => s.trim()), log: kind === 'edit' ? current.log : [] }
        } else {
          for (const key of Object.keys(row)) {
            row[key] = row[key].trim()
            if (['price', 'attempts', 'passed', 'inspected', 'defective', 'complaint'].includes(key)) row[key] = Number(row[key])
          }
          if (kind === 'quote') row.currency = row.currency.toUpperCase()
          if (kind === 'improvement') row.closed = row.closed === 'closed'
          const record = event || { kind, ...row }
          const log = next.suppliers[index].log
          if (log.some(e => JSON.stringify(e) === JSON.stringify(record)) &&
            !confirm(t('已有相同紀錄，仍要新增？', 'Identical record exists. Add again?'))) return
          log.push(record)
        }
        commit(next, index)
      })
      form.querySelector('input,select,button')?.focus()
    }

    function render() {
      const tools = el('div', null, 'row')
      tools.append(button('add', title.add, () => editor('add'), 'primary'),
        button('weights', title.weights, () => editor('weights')))
      if (!demo) {
        const file = el('input')
        file.type = 'file'
        file.accept = '.json,application/json'
        file.hidden = true
        file.addEventListener('change', () => { load(file.files[0]); file.value = '' })
        tools.append(button('export', t('匯出 JSON', 'Export JSON'), download),
          button('import', t('還原備份', 'Restore'), () => file.click()), file)
        if (undo) tools.append(button('undo', t('復原還原', 'Undo restore'), () => commit(undo, 0)))
      }
      tools.append(button('demo', demo ? t('退出範例', 'Exit demo') : t('試用範例', 'Try demo'), () => {
        demo = demo ? null : demoData()
        selected = 0
        filter = view = ''
        flash('')
        render()
      }))
      const hint = demo ? t('範例模式 · 退出即清除，不會儲存變更。', 'Demo mode · changes discarded on exit.') :
        t('僅存此瀏覽器，清除網站資料會刪除紀錄。請定期匯出並妥善保管未加密的備份。請勿填寫個資。',
          'Browser only. Clearing site data removes records. Export regularly, protect unencrypted backups and omit personal data.')
      main.replaceChildren(tools, el('p', hint, demo ? 'demo' : 'hint'))
      if (!data().suppliers.length) {
        main.append(el('div', t('新增供應商與 SKU，開始追蹤報價與履約紀錄。', 'Add a supplier and SKUs to start recording quotes and performance.'), 'empty'))
        return
      }
      const grid = el('div', null, 'grid')
      const side = el('div')
      const search = el('input')
      search.type = 'search'
      search.placeholder = t('搜尋名稱或 SKU', 'Name or SKU')
      search.setAttribute('aria-label', search.placeholder)
      search.value = filter
      const list = el('div', null, 'list')
      const detail = el('div')
      grid.append(side, detail)
      side.append(search, list)
      main.append(grid)
      function update() {
        const matches = data().suppliers.flatMap((v, i) => [v.name, ...v.skus].some(s => s.toLowerCase().includes(filter.trim().toLowerCase())) ? [i] : [])
        list.replaceChildren()
        detail.replaceChildren()
        if (!matches.length) {
          list.append(el('p', t('查無資料', 'No matches')))
          return
        }
        if (!matches.includes(selected)) selected = matches[0]
        for (const i of matches) {
          const v = data().suppliers[i]
          const b = button('select', v.name, () => { selected = i; view = ''; update() })
          b.setAttribute('aria-pressed', String(i === selected))
          b.append(el('small', v.skus.join(' · ')))
          list.append(b)
        }
        const v = active()
        const heading = el('div', null, 'row')
        heading.append(el('strong', v.name), button('edit', title.edit, () => editor('edit')))
        const { rates, value, used } = score(v.log, data().weights)
        heading.append(el('strong', (value === null ? '—' : value.toFixed(1)) + ' / 100', 'score'))
        const cards = el('div', null, 'cards')
        rates.forEach(([n, d], i) => {
          const card = el('div')
          card.append(el('small', metrics[i]), el('strong', d ? (100 * n / d).toFixed(1) + '%' : '—'),
            el('small', n + '/' + d + t(' · 權重 ', ' · wt ') + data().weights[i]))
          cards.append(card)
        })
        const note = t('累積分數＝各比率 × 權重的總和 ÷ 有資料的權重總和 ', 'All-time score = sum of rates × weights / observed weight ') +
          used + '/' + data().weights.reduce((a, b) => a + b) + t('。缺資料不計。', '. Missing rates excluded.')
        const actions = el('div', null, 'row')
        for (const k of Object.keys(kinds)) {
          if (k === 'visit' && demo) continue
          actions.append(button(k, '+ ' + title[k], () => editor(k)))
        }
        const line = el('div', null, 'row')
        const pick = el('select')
        pick.setAttribute('aria-label', t('篩選歷程', 'Filter history'))
        pick.add(new Option(t('全部歷程', 'All history'), ''))
        for (const k of Object.keys(kinds)) pick.add(new Option(title[k], k))
        pick.value = view
        pick.addEventListener('change', () => { view = pick.value; update() })
        line.append(pick, el('small', t('日期由新到舊', 'Newest first')))
        const history = el('div', null, 'history')
        for (const { event: e, index } of ordered(v.log)) {
          if (view && e.kind !== view) continue
          const item = el('div')
          item.append(el('small', (e.asOf || e.date) + ' · #' + (index + 1) + ' · ' + title[e.kind] + (e.sku ? ' · ' + e.sku : '')),
            el('div', describe(e)))
          history.append(item)
        }
        if (!history.childElementCount) history.append(el('p', t('尚無紀錄', 'No records yet')))
        detail.append(heading, cards, el('p', note, 'hint'), actions, line, history)
      }
      search.addEventListener('input', () => { filter = search.value; update() })
      update()
    }
    try {
      saved = await transact()
      flash('')
      render()
    } catch { flash(unavailable, true) }
  }

  return { mount, blank, demoData, score, validate, parseBackup, ordered, snapshot }
})
