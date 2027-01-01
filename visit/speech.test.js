// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('./speech.js');
const {usable} = globalThis.VisitSpeech;

test('discard empty, looping or wrong-language ASR drafts', () => {
  for(const text of ['',null,'x'.repeat(32001),'15 15 15 15 15 15 15','-3'.repeat(16),'出貨'.repeat(17),'ships January 15']){
    assert.equal(usable(text,'zh'), false);
  }
  assert.equal(usable('LT-12 一月十五 出貨五百件','zh'),true);
  assert.equal(usable('Five hundred lamps, January 15','en'),true);
  assert.equal(usable('五百件','en'),false);
});
