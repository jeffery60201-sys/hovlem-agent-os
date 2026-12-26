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
const styles = ['style.css', 'bd.css'];
const scripts = ['engine.js', 'pipeline.js', 'leads-csv.js', 'app.js', 'bd.js'];
const template = [
  '<!doctype html><html><head>',
  '<meta http-equiv="Content-Security-Policy" content="' + policy + '">',
  ...styles.map(file => '<link rel="stylesheet" href="' + file + '?v=020">'),
  '</head><body>',
  ...scripts.map(file => '<script src="' + file + '?v=020"></script>'),
  '</body></html>'
].join('\r\n');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hovlem-build-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, contents) => fs.writeFileSync(path.join(root, file), contents, 'utf8');
  write('index.html', template);
  write('style.css', 'body { color: #123; }\r\n');
  write('bd.css', 'main { margin: 0; }\r');
  write('engine.js', 'const price = "$&";\r\n');
  write('pipeline.js', 'const stage = "lead";\r');
  write('leads-csv.js', 'const fields = ["company","stage"];\n');
  write('app.js', 'console.log("報價", price);\r');
  write('bd.js', 'console.log("開發", stage, fields);\r\n');
  return { root, write };
}

function verifySources(result, expectedStyles, expectedScripts) {
  const inlineStyles = [...result.matchAll(/<style>(.*?)<\/style>/gs)].map(match => match[1]);
  const inlineScripts = [...result.matchAll(/<script>(.*?)<\/script>/gs)].map(match => match[1]);
  assert.deepEqual(inlineStyles, expectedStyles);
  assert.deepEqual(inlineScripts, expectedScripts);
  const hashes = inlineScripts.map(s => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'");
  const expected = policy.replace("script-src 'self'", 'script-src ' + hashes.join(' '));
  assert.ok(result.includes('content="' + expected + '"'));
  return hashes;
}

test('standalone CLI builds relative to itself and pins all five scripts in dependency order', t => {
  const { root, write } = fixture(t);
  const cli = path.join(root, 'bundle.js');
  fs.copyFileSync(require.resolve('./bundle.js'), cli);
  execFileSync(process.execPath, [cli], { cwd: os.tmpdir() });
  const target = path.join(root, 'dist', 'HOVLEM-Agent-OS.html');
  const result = fs.readFileSync(target, 'utf8');
  assert.doesNotMatch(result, /\r|src="|href="/);
  const hashes = verifySources(result, ['body { color: #123; }\n', 'main { margin: 0; }\n'], [
    'const price = "$&";\n', 'const stage = "lead";\n', 'const fields = ["company","stage"];\n',
    'console.log("報價", price);\n', 'console.log("開發", stage, fields);\n'
  ]);
  write('bd.js', 'console.log(123);');
  assert.equal(bundle(root), target);
  const next = fs.readFileSync(target, 'utf8');
  assert.ok(hashes.slice(0, -1).every(hash => next.includes(hash)));
  assert.ok(!next.includes(hashes.at(-1)));
});

test('rejects missing, duplicate, unexpected or reordered template markers', t => {
  const { root, write } = fixture(t);
  for (const value of [
    template.replace(policy, ''),
    template.replace('bd.css', 'missing.css'),
    template.replace('leads-csv.js', 'other.js'),
    template + '<script src="bd.js"></script>',
    template + '<script src="extra.js"></script>',
    template + '<link rel="stylesheet" href="extra.css">',
    template.replace('style.css', 'TEMP').replace('bd.css', 'style.css').replace('TEMP', 'bd.css'),
    template.replace('pipeline.js', 'TEMP').replace('leads-csv.js', 'pipeline.js').replace('TEMP', 'leads-csv.js')
  ]) {
    write('index.html', value);
    assert.throws(() => bundle(root), /index.html/);
  }
});

test('rejects embedded closing tags before overwriting a working bundle', t => {
  const { root, write } = fixture(t);
  const target = bundle(root);
  const original = fs.readFileSync(target, 'utf8');
  for (const file of [...scripts, ...styles]) {
    write(file, scripts.includes(file) ? 'const unsafe = "</sCrIpT >";' : '/* </STYLE> */');
    assert.throws(() => bundle(root), /closing tags/);
    write(file, '/* safe */');
  }
  assert.equal(fs.readFileSync(target, 'utf8'), original);
});

test('portable app includes the MIT notice and current quote and BD modules', t => {
  const { root } = fixture(t);
  for (const file of ['index.html', ...styles, ...scripts]) {
    fs.copyFileSync(path.join(__dirname, file), path.join(root, file));
  }
  const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8').replace(/\r\n?/g, '\n');
  const html = fs.readFileSync(bundle(root), 'utf8');
  assert.ok(html.includes(read('LICENSE').trim()));
  verifySources(html, styles.map(read), scripts.map(read));
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet/i);
});
