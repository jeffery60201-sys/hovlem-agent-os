// SPDX-License-Identifier: MIT
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const sample = require('./example.json');
const engine = require('./engine.js');

function run(args, input = '', status = 0) {
  const result = spawnSync(process.execPath, ['cli.js', ...args], {
    cwd: __dirname, input, encoding: 'utf8', timeout: 10000
  });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  if (status === 0) {
    assert.equal(result.stderr, '');
    return result.stdout;
  }
  assert.equal(result.stdout, '');
  assert.doesNotMatch(result.stderr, /\n\s+at /);
  return result.stderr;
}

test('help works without a project', () => {
  assert.match(run(['--help']), /Usage: node cli\.js/);
});

test('file input prints an on-time comparison, not the cheaper late quote', () => {
  const report = run(['example.json']);
  assert.match(report, /q1\s+1200\s+0\s+6420\.00/);
  assert.match(report, /q2\s+1500\s+300\s+7375\.00/);
  assert.match(report, /-5\s+No\s+Moss Supply/);
  assert.match(report, /Cedar Works \(q1\).*955\.00/);
});

test('JSON output accepts UTF-8 BOM and implicit standard input', () => {
  const report = run(['--format', 'json'], '\ufeff' + JSON.stringify(sample));
  assert.deepEqual(JSON.parse(report), engine.analyze(sample));
});

test('explicit stdin and Traditional Chinese with no on-time options', () => {
  const report = run(['-l', 'zh', '-'], JSON.stringify({ ...sample, deadline: 2 }));
  assert.match(report, /沒有能準時到貨的方案/);
});

test('CSV preserves the engine output, including the BOM and line endings', () => {
  assert.equal(run(['-f', 'csv', 'example.json']), engine.csv(sample));
});

test('brief selects the requested language', () => {
  const report = run(['--format=brief', '--lang=zh', 'example.json']);
  assert.equal(report.trimEnd(), engine.brief(sample, 'zh').trimEnd());
});

test('invalid flags, missing files and invalid projects exit cleanly', () => {
  assert.match(run(['--format', 'html'], '', 1), /--format/);
  assert.match(run(['--lang', 'fr'], '', 1), /--lang/);
  assert.match(run(['a', 'b'], '', 1), /one project/);
  assert.match(run(['missing-file.json'], '', 1), /ENOENT/);
  assert.match(run([], '', 1), /Empty input/);
  assert.match(run([], '{"secret": bad}', 1), /UTF-8 JSON/);
  assert.match(run([], Buffer.from([0xff]), 1), /UTF-8 JSON/);
  assert.match(run([], '{}', 1), /title/i);
});

test('oversized standard input fails before parsing', () => {
  assert.match(run([], ' '.repeat(128 * 1024 + 1), 1), /128 KiB/);
});
