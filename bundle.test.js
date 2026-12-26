// SPDX-License-Identifier: MIT
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const bundle = require('./bundle.js');

const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'";
const template = [
  '<!doctype html><html><head>',
  '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
  '<link rel="stylesheet" href="style.css">',
  '</head><body>',
  '<script src="engine.js"></script>',
  '<script src="app.js"></script>',
  '</body></html>'
].join('\r\n');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hovlem-build-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, contents) => fs.writeFileSync(path.join(root, file), contents, 'utf8');
  write('index.html', template);
  write('style.css', 'body { color: #123; }\r\n');
  write('engine.js', 'const price = "$&";\r\n');
  write('app.js', 'console.log("報價", price);\r');
  return { root, write };
}

test('standalone CLI builds relative to itself and pins the exact two inline scripts', t => {
  const { root, write } = fixture(t);
  const cli = path.join(root, 'bundle.js');
  fs.copyFileSync(require.resolve('./bundle.js'), cli);
  execFileSync(process.execPath, [cli], { cwd: os.tmpdir() });
  const target = path.join(root, 'dist', 'HOVLEM-Agent-OS.html');
  const result = fs.readFileSync(target, 'utf8');
  assert.doesNotMatch(result, /\r|src="|href="/);
  assert.ok(result.includes('<style>body { color: #123; }\n</style>'));
  const scripts = [...result.matchAll(/<script>(.*?)<\/script>/gs)].map(match => match[1]);
  assert.deepEqual(scripts, ['const price = "$&";\n', 'console.log("報價", price);\n']);
  const hashes = scripts.map(s => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'");
  const expected = policy.replace("script-src 'self'", 'script-src ' + hashes.join(' '));
  assert.ok(result.includes('content="' + expected + '"'));
  write('app.js', 'console.log(123);');
  assert.equal(bundle(root), target);
  const next = fs.readFileSync(target, 'utf8');
  assert.ok(next.includes(hashes[0]) && !next.includes(hashes[1]));
});

test('rejects missing, duplicate or reordered template markers', t => {
  const { root, write } = fixture(t);
  for (const value of [
    template.replace(policy, ''),
    template + '<script src="app.js"></script>',
    template.replace('engine.js', 'TEMP').replace('app.js', 'engine.js').replace('TEMP', 'app.js')
  ]) {
    write('index.html', value);
    assert.throws(() => bundle(root), /index.html/);
  }
});

test('rejects embedded closing tags before overwriting a working bundle', t => {
  const { root, write } = fixture(t);
  const target = bundle(root);
  const original = fs.readFileSync(target, 'utf8');
  write('engine.js', 'const unsafe = "</sCrIpT >";');
  assert.throws(() => bundle(root), /closing tags/);
  write('engine.js', 'const safe = true;');
  write('style.css', '/* </STYLE> */');
  assert.throws(() => bundle(root), /closing tags/);
  assert.equal(fs.readFileSync(target, 'utf8'), original);
});

test('portable app includes the MIT notice, the live scripts and the stylesheet', t => {
  const { root } = fixture(t);
  for (const file of ['index.html', 'engine.js', 'app.js', 'style.css']) {
    fs.copyFileSync(path.join(__dirname, file), path.join(root, file));
  }
  const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n?/g, '\n');
  const html = fs.readFileSync(bundle(root), 'utf8');
  assert.ok(html.includes(read('LICENSE').trim()));
  assert.ok(html.includes('<style>' + read('style.css') + '</style>'));
  for (const file of ['engine.js', 'app.js']) {
    assert.ok(html.includes('<script>' + read(file) + '</script>'));
  }
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet/i);
});
