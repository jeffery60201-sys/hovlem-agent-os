// SPDX-License-Identifier: MIT
(function (global) {
  'use strict'
  const W = 384, H = 256
  function node(tag, text, id) {
    const el = document.createElement(tag)
    if (text) el.textContent = text
    if (id) el.id = 'proof-' + id
    return el
  }
  function mount(root, { en = false } = {}) {
    const lab = global.VisitImages
    const t = (zh, english) => en ? english : zh
    const names = { lantern: t('提燈', 'Lantern'), carton: t('紙箱', 'Carton'), plush: t('絨毛熊', 'Plush') }
    const changes = {
      lantern: t('星形吊飾變暗、燈罩出現刮痕', 'Darkened star and a scratch'),
      carton: t('條碼遭遮擋', 'Obscured barcode'),
      plush: t('右側眼睛缺失', 'Missing eye on the right')
    }
    const status = { clear: t('未見差異', 'Clear'), suspect: t('待複核', 'Review'), retake: t('請重拍', 'Retake') }
    const scenarios = {
      same: t('原圖', 'Original'), dimmer: t('較暗', 'Dimmer'), brighter: t('較亮', 'Brighter'),
      shift: t('輕微位移', 'Small shift'), noise: t('雜訊', 'Noise'), defect: t('瑕疵', 'Defect'),
      'defect-dim': t('瑕疵＋偏暗', 'Dim defect'), rotated: t('旋轉', 'Rotation'),
      dark: t('過暗', 'Too dark'), far: t('大幅位移', 'Large shift')
    }
    const app = node('section', '', 'lab')
    root.replaceChildren(app)
    app.append(node('h3', t('影像差異檢查', 'Visual comparison')),
      node('p', t('本機以合成圖測試固定機位的影像比對。尚未以實拍照片驗證，不能用於產線放行。', 'Local comparison of synthetic images from a fixed camera. Unvalidated on real photos and unsuitable for production approval.')))
    if (!lab?.checks || !global.VisitVision) {
      app.append(node('p', t('無法載入影像範例，請重新載入頁面。', 'Image examples unavailable. Reload this page.')))
      return
    }
    const controls = node('div', '', 'controls')
    app.append(controls)
    function select(id, title, entries) {
      const label = node('label', title)
      const input = node('select', '', id)
      for (const [value, caption] of entries) input.add(new Option(caption, value))
      label.append(input)
      controls.append(label)
      return input
    }
    const product = select('product', t('產品', 'Product'), lab.products.map(p => [p, names[p]]))
    const light = select('light', t('光線', 'Lighting'), [
      [0, t('標準', 'Normal')], [-10, t('偏暗', 'Slightly dim')], [-17, scenarios.dimmer], [10, scenarios.brighter], [-100, scenarios.dark]
    ])
    const angle = select('angle', t('角度', 'Angle'), [[0, '0°'], [12, '12°']])
    const offsets = ['shift', 'noise', 'far']
    const effect = select('effect', t('拍攝情況', 'Capture'), [['none', t('穩定', 'Stable')], ...offsets.map(id => [id, scenarios[id]])])
    const toggle = node('label', '', 'toggle')
    const defect = node('input', '', 'defect')
    defect.type = 'checkbox'
    defect.checked = true
    const change = node('span')
    toggle.append(defect, t('加入瑕疵', 'Add defect'), change)
    const pair = node('div', '', 'pair')
    function frame(id, caption) {
      const figure = node('figure')
      const canvas = node('canvas', '', id)
      canvas.width = W
      canvas.height = H
      canvas.setAttribute('role', 'img')
      figure.append(node('figcaption', caption), canvas)
      pair.append(figure)
      return canvas
    }
    const reference = frame('reference', t('良品參考圖', 'Reference'))
    const sample = frame('sample', t('檢查圖', 'Test image'))
    const result = node('output', '', 'result')
    result.setAttribute('aria-live', 'polite')
    app.append(toggle, pair, result)
    const cache = new Map()
    function pixels(key, bad) {
      const id = key + Number(bad)
      if (!cache.has(id)) cache.set(id, lab.make(key, bad))
      return cache.get(id)
    }
    function paint(canvas, image, boxes = []) {
      const ctx = canvas.getContext('2d')
      ctx.putImageData(new ImageData(image, W, H), 0, 0)
      // VisitVision returns coordinates in the original test image.
      for (const box of boxes) {
        const rect = [box.x - 3, box.y - 3, box.w + 6, box.h + 6]
        ctx.lineWidth = 5
        ctx.strokeStyle = '#fff'
        ctx.strokeRect(...rect)
        ctx.lineWidth = 3
        ctx.strokeStyle = '#b91e37'
        ctx.strokeRect(...rect)
      }
    }
    function run() {
      const key = product.value
      const master = pixels(key, false)
      const args = lab.checks.find(c => c[0] === effect.value)?.slice(5) || []
      const test = lab.camera(pixels(key, defect.checked), Number(angle.value), Number(light.value), ...args)
      const { status: verdict, reason, boxes } = global.VisitVision.compare(master, test, W, H)
      change.textContent = changes[key]
      paint(reference, master)
      paint(sample, test, boxes)
      reference.setAttribute('aria-label', names[key] + t('良品參考圖', ' reference'))
      sample.setAttribute('aria-label', names[key] + ' · ' + (defect.checked ? changes[key] : scenarios.same) + ' · ' + status[verdict])
      result.dataset.status = verdict
      result.dataset.boxes = String(boxes.length)
      const advice = {
        clear: t('未找到超過門檻的差異，仍需人工確認。', 'No differences exceeded the threshold. Verify manually.'),
        suspect: t('紅框標出 ' + boxes.length + ' 處差異，請對照良品確認。', 'Differences outlined in red (' + boxes.length + '). Check against the reference.'),
        retake: reason === 'quality' ? t('請調整光線並確認對焦。', 'Adjust the lighting and check focus.') :
          t('請依良品圖的角度與位置重新拍攝。', 'Match the angle and framing of the reference.')
      }
      result.replaceChildren(node('strong', status[verdict]), node('span', advice[verdict]))
    }
    controls.addEventListener('change', run)
    defect.addEventListener('change', run)
    run()

    function replay(key, scenario) {
      const [id, , bad, degrees = 0, exposure = 0] = scenario
      product.value = key
      angle.value = String(degrees)
      light.value = String(exposure)
      defect.checked = bad
      effect.value = offsets.includes(id) ? id : 'none'
      run()
      product.focus({ preventScroll: true })
      controls.scrollIntoView({ block: 'nearest' })
    }

    const details = node('details')
    const summary = node('summary', t('合成測試', 'Synthetic checks'))
    const total = node('span', '', 'total')
    summary.append(total)
    const matrix = node('table', '', 'matrix')
    const header = matrix.createTHead().insertRow()
    for (const label of [t('情境／預期', 'Case / target'), ...lab.products.map(k => names[k])]) {
      const th = node('th', label)
      th.scope = 'col'
      header.append(th)
    }
    const body = matrix.createTBody()
    const rows = new Map()
    for (const [id, expected] of lab.checks) {
      const row = body.insertRow()
      const th = node('th', scenarios[id])
      th.scope = 'row'
      th.append(node('small', status[expected]))
      row.append(th)
      rows.set(id, row)
    }
    details.append(summary, node('p', t('點選結果重現情境。符合預期的案例數只反映這組合成測試。', 'Select a result to replay it. Agreement applies only to these synthetic cases.')), matrix)
    app.append(details)
    let count = 0, passed = 0
    const size = lab.products.length * lab.checks.length
    function progress() {
      total.dataset.count = String(count)
      total.dataset.passed = String(passed)
      total.textContent = count === size ? passed + ' / ' + size + t(' 符合預期', ' matched') :
        t('測試中 ', 'Testing ') + count + ' / ' + size
    }
    // Allow the controls and images to paint between product runs.
    function checkNext(i) {
      if (!root.contains(app)) return
      const key = lab.products[i]
      for (const item of lab.assess(key)) {
        const { id, actual, expected } = item
        const ok = actual === expected
        if (ok) passed++
        count++
        const btn = node('button', (ok ? '' : '✕ ') + status[actual])
        btn.type = 'button'
        btn.dataset.case = id
        btn.dataset.product = key
        btn.dataset.match = String(ok)
        btn.setAttribute('aria-label', [names[key], scenarios[id], status[actual], t('重現情境', 'Replay')].join(' · '))
        btn.addEventListener('click', () => replay(key, lab.checks.find(c => c[0] === id)))
        rows.get(id).insertCell().append(btn)
      }
      progress()
      if (i + 1 < lab.products.length) setTimeout(() => checkNext(i + 1), 20)
    }
    progress()
    setTimeout(() => checkNext(0), 20)
  }
  global.VisitProof = { mount }
})(globalThis)
