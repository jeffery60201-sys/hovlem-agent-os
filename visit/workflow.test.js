// SPDX-License-Identifier: MIT
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./engine.js');

function visit(notes) {
  return V.create({ site: 'F-07', date: '2027-01-02', asOf: '2027-01-04', notes });
}

const details = {
  owner: 'QA',
  due: '2027-01-03',
  priority: 'high',
  category: 'packaging',
  action: 'Check the carton labels against the approved sample.'
};

function transition(board, fn, ...args) {
  const before = JSON.stringify(board);
  const next = fn(board, ...args);
  assert.notEqual(next, board);
  assert.equal(JSON.stringify(board), before, 'A transition modified its input');
  return next;
}

function counts(board, pending, open, closed, overdue) {
  const totals = V.summary(board);
  for (const [key, expected] of Object.entries({ pending, open, closed, overdue })) {
    assert.equal(totals[key], expected, key);
  }
}

test('line order, duplicate observations and bilingual fields survive intake', () => {
  const line = '條碼貼錯｜負責：包裝組｜期限：2027-01-03｜重大';
  const board = visit([
    '  ' + line + '  ', '', '  ', 'Label issue | Owner: QA | Due: 2027-01-04 | normal', line
  ].join('\r\n'));
  assert.deepEqual(board.items.map(i => [i.id, i.owner, i.due, i.priority, i.state]), [
    ['F01', '包裝組', '2027-01-03', 'high', 'pending'],
    ['F02', 'QA', '2027-01-04', 'normal', 'pending'],
    ['F03', '包裝組', '2027-01-03', 'high', 'pending']
  ]);
  assert.match(board.items[0].source, /^條碼貼錯/);
  assert.equal(board.items[0].source, board.items[2].source);
  counts(board, 3, 0, 0, 2);
  assert.equal(V.email(board), '');
});

test('missing, blank and conflicting fields stay unresolved', () => {
  const board = visit([
    'Check the seals',
    'Loose tray | Owner: | Due: 2027-04-31 | high',
    '外箱磨損｜負責：甲組｜負責：乙組｜期限：2027-01-05｜期限：2027-01-06｜一般'
  ].join('\n'));
  assert.deepEqual(board.items.map(i => [i.owner, i.due, i.priority]), [
    ['', '', ''], ['', '', 'high'], ['', '', 'normal']
  ]);
  for (const item of board.items) assert.throws(() => V.confirmItem(board, item.id));
  counts(board, 3, 0, 0, 0);
});

test('calendar dates distinguish leap days and reject rollover', () => {
  const board = visit('Seal check | Due: 2027-02-29\nTray check | Due: 2028-02-29');
  assert.deepEqual(board.items.map(i => i.due), ['', '2028-02-29']);
  assert.throws(() => V.create({ ...board, date: '2027-02-30', notes: 'Check labels' }));
});

test('every review requirement is enforced independently', () => {
  const board = visit('Check labels');
  for (const invalid of [
    { owner: '  ' }, { due: '' }, { due: '2027-01-01' }, { priority: '' },
    { category: 'review' }, { action: '  ' }
  ]) {
    assert.throws(() => {
      const edited = V.edit(board, 'F01', { ...details, ...invalid });
      V.confirmItem(edited, 'F01');
    }, JSON.stringify(invalid));
  }
  const sameDay = V.edit(board, 'F01', { ...details, due: board.date });
  counts(V.confirmItem(sameDay, 'F01'), 0, 1, 0, 1);
});

test('closure needs confirmation and evidence, reopening requires another review', () => {
  const draft = transition(visit('Check labels'), V.edit, 'F01', details);
  assert.throws(() => V.close(draft, 'F01', 'photo-01'));
  const open = transition(draft, V.confirmItem, 'F01');
  assert.throws(() => V.reopen(open, 'F01'));
  assert.throws(() => V.close(open, 'F01', ' \t '));
  counts(open, 0, 1, 0, 1);
  const closed = transition(open, V.close, 'F01', 'photo-01');
  assert.equal(closed.items[0].evidence, 'photo-01');
  counts(closed, 0, 0, 1, 0);
  assert.equal(V.email(closed), '');
  const reopened = transition(closed, V.reopen, 'F01');
  counts(reopened, 1, 0, 0, 1);
  assert.throws(() => V.close(reopened, 'F01', 'photo-02'));
  assert.equal(V.email(reopened), '');
});

function reviewedPair() {
  const board = visit('InternalNoteA\nInternalNoteB');
  const first = V.edit(board, 'F01', { ...details, owner: 'TeamAlpha', evidence: 'PrivateRefA' });
  const both = V.edit(first, 'F02', { ...details, owner: 'TeamBeta', due: board.asOf });
  const partial = V.confirmItem(both, 'F01');
  const ready = V.confirmItem(partial, 'F02');
  return { partial, ready, mixed: V.close(ready, 'F02', 'PrivateRefB') };
}

test('outbound draft requires full review and includes only open IDs and public text', () => {
  const { partial, ready, mixed } = reviewedPair();
  counts(partial, 1, 1, 0, 1);
  assert.equal(V.email(partial), '');
  assert.match(V.email(ready), /F02/);
  const email = V.email(mixed);
  assert.match(email, /F01/);
  assert.doesNotMatch(email, /F02|InternalNote|TeamAlpha|TeamBeta|PrivateRef/i);
  counts(mixed, 0, 1, 1, 1);
  const revised = transition(mixed, V.edit, 'F01', { due: '2027-01-05' });
  counts(revised, 1, 0, 1, 0);
  assert.equal(revised.items[0].owner, 'TeamAlpha');
  assert.equal(V.email(revised), '');
});

test('restoring a mixed board invalidates all prior approvals', () => {
  const { mixed } = reviewedPair();
  const restored = V.restore(JSON.stringify(mixed));
  assert.deepEqual(restored.items.map(i => i.state), ['pending', 'pending']);
  counts(restored, 2, 0, 0, 1);
  assert.equal(V.email(restored), '');
  assert.throws(() => V.close(restored, 'F01', 'photo-03'));
});

test('malformed imports fail before they can become a working board', () => {
  const board = visit('Check labels');
  assert.throws(() => V.restore('{'));
  for (const invalid of [
    null, {}, { ...board, items: {} }, { ...board, items: [null] },
    { ...board, date: '2027-13-01' }, { ...board, asOf: 'not-a-date' }
  ]) {
    assert.throws(() => V.restore(JSON.stringify(invalid)));
  }
});
