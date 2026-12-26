// SPDX-License-Identifier: MIT
// Build the offline edition from the same sources as the browser application.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

function bundle(root) {
  // HTML parsers convert both CRLF and CR to LF before CSP verification.
  const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n?/g, '\n');
  const html = read('index.html');
  const style = read('style.css');
  const scripts = ['engine.js', 'app.js'].map(read);
  const policy = "script-src 'self'";
  const link = '<link rel="stylesheet" href="style.css">';
  const engine = '<script src="engine.js"></script>';
  const app = '<script src="app.js"></script>';

  // Reject unexpected templates and raw closing tags instead of silently
  // producing a partly linked file or changing the meaning of a string literal.
  let previous = -1;
  for (const marker of [policy, link, engine, app]) {
    const index = html.indexOf(marker);
    if (index <= previous || index !== html.lastIndexOf(marker)) {
      throw new Error('Expected one occurrence in index.html, in source order: ' + marker);
    }
    previous = index;
  }
  if (/<\/style\b/i.test(style) || scripts.some(source => /<\/script\b/i.test(source))) {
    throw new Error('Escape embedded closing tags before inlining CSS or JavaScript.');
  }

  const hashes = scripts.map(source =>
    "'sha256-" + createHash('sha256').update(source, 'utf8').digest('base64') + "'");
  // Replace from the end and use callbacks so source text containing dollar
  // signs or template markers remains literal.
  const result = html
    .replace(app, () => '<script>' + scripts[1] + '</script>')
    .replace(engine, () => '<script>' + scripts[0] + '</script>')
    .replace(link, () => '<style>' + style + '</style>')
    .replace(policy, () => 'script-src ' + hashes.join(' '));

  const target = path.join(root, 'dist', 'HOVLEM-Agent-OS.html');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, result, 'utf8');
  return target;
}

if (require.main === module) console.log(bundle(__dirname));
module.exports = bundle;
