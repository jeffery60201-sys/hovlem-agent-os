// SPDX-License-Identifier: MIT
'use strict'

const byId = id => document.getElementById(id)
const first = { id: 'GR-01', batch: 'A', qty: 688 }
const second = { id: 'GR-02', batch: 'B', qty: 500 }
const extra = { id: 'GR-03', batch: 'A', qty: 12 }

const steps = [
  [first, '第一批少了 12 件', 'A 批預計 700 件，倉庫只點到 688 件。B 批尚未到倉。', '實收 688 件'],
  [second, '第二批足量到貨', 'B 批實收 500 件。核對入庫累計後，再判斷能否結案。', '實收 500 件'],
  [second, '重送收貨單，會多算一次嗎？', '倉庫沒收到回應，準備重送 GR-02。先看未交量，再重送比對。', '重送 GR-02'],
  [extra, '補回缺少的 12 件', '先查看英文草稿，或試試下方的例外情況。確認補貨到倉後，用新單號補收。', '補收 12 件'],
  [second, '兩批數量都已核對', '入庫單共三張。即使結案後重送第二張，已入庫的總量也應保持不變。', '再重送 GR-02']
]
const outcomes = {
  posted: ['已入庫', '已登記實收'],
  retry: ['不重複入庫', '同單號、同批次及件數，略過本次重送'],
  conflict: ['待覆核', '同一收貨單的內容不同，保留原始紀錄，請人工覆核'],
  over: ['待覆核', '超過該批未交量，整筆暫停入庫，請人工覆核'],
  invalid: ['無效數量', '實收數量必須是正整數，本次未入庫']
}

let ledger, stage, attempts
function cell(tag, value) {
  const el = document.createElement(tag)
  el.textContent = value
  return el
}

function renderMail() {
  const state = ledger.snapshot()
  byId('noMail').hidden = state.received > 0
  byId('paused').hidden = !state.pending
  byId('message').hidden = !state.received || !!state.pending
  byId('copy').disabled = !!state.pending
  byId('schedule').hidden = !state.open
  byId('advice').hidden = !state.open
  byId('draft').textContent = SplitReceipts.draft(state, byId('time').value)
  byId('copied').textContent = ''
}

function render() {
  const state = ledger.snapshot()
  byId('received').textContent = state.received.toLocaleString('en-US')
  byId('open').textContent = state.open.toLocaleString('en-US')
  byId('meter').value = state.received
  const held = state.pending
  byId('status').textContent = held ? '例外待覆核' : !state.received ? '等待入庫' : state.open ? '未交完' : '已收齊'
  byId('status').classList.toggle('warning', !!held)
  byId('rows').replaceChildren()
  for (const line of state.lines) {
    const row = document.createElement('tr')
    row.append(cell('th', line.batch + ' 批'), cell('td', line.planned),
      cell('td', line.received), cell('td', line.open))
    byId('rows').append(row)
  }
  const [, title, hint, action] = steps[stage]
  byId('step').textContent = held ? 'HOLD　/　暫停' : stage === 4 ? 'COMPLETE　/　完成' : 'STEP　0' + (stage + 1) + ' / 04'
  byId('task').textContent = held ? '模擬例外尚未入庫' : title
  byId('hint').textContent = held
    ? held.batch + ' 批這次送出 ' + held.qty + ' 件。核對後，確認排除此筆模擬紀錄，才會恢復草稿。'
    : hint
  byId('next').hidden = !!held
  byId('dismiss').hidden = !held
  byId('next').textContent = action
  byId('tests').hidden = stage < 2 || !!held
  byId('counter').textContent = attempts + ' 次操作 · ' + state.entries + ' 張入庫單'
  byId('empty').hidden = attempts > 0
  renderMail()
}

function attempt(entry, guided = false) {
  const result = ledger.receive(entry)
  if (result === 'pending') return
  const [label, note] = outcomes[result]
  const state = ledger.snapshot()
  const event = document.createElement('li')
  event.dataset.result = result
  event.append(cell('b', entry.id), cell('span', entry.batch + ' 批 · ' + entry.qty + ' 件'), cell('strong', label))
  byId('events').prepend(event)
  attempts++
  byId('events').scrollTop = 0
  byId('feedback').textContent = entry.id + '　' + note + '。未交 ' + state.open + ' 件。'
  byId('feedback').dataset.result = result
  if (guided && (result === 'posted' || result === 'retry')) stage = Math.min(stage + 1, 4)
  render()
  if (state.pending) byId('dismiss').focus()
}

function reset() {
  ledger = SplitReceipts.create()
  stage = attempts = 0
  byId('events').replaceChildren()
  byId('time').value = '15:00'
  byId('feedback').textContent = ''
  render()
}

byId('next').addEventListener('click', () => attempt(steps[stage][0], true))
byId('over').addEventListener('click', () => attempt({ id: 'EX-01', batch: 'A', qty: 13 }))
byId('conflict').addEventListener('click', () => attempt({ ...second, qty: 499 }))
byId('invalid').addEventListener('click', () => attempt({ id: 'EX-02', batch: 'B', qty: 0 }))
byId('reset').addEventListener('click', reset)
byId('dismiss').addEventListener('click', () => {
  const held = ledger.dismiss()
  if (!held) return
  byId('events').querySelector('strong').textContent = '已排除'
  byId('feedback').textContent = held.id + '　本次模擬例外已排除，未新增入庫量。草稿已恢復。'
  byId('feedback').dataset.result = 'retry'
  render()
  byId('next').focus()
})
byId('time').addEventListener('input', renderMail)
byId('copy').addEventListener('click', async () => {
  const text = byId('draft').textContent
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    if (text === byId('draft').textContent) byId('copied').textContent = '已複製'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(byId('draft'))
    const selection = window.getSelection()
    selection.removeAllRanges()
    selection.addRange(range)
    byId('copied').textContent = '已選取，請手動複製。'
  }
})
reset()
