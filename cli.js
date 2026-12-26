#!/usr/bin/env node
// SPDX-License-Identifier: MIT
'use strict';

const { createReadStream } = require('node:fs');
const { parseArgs, TextDecoder } = require('node:util');
const engine = require('./engine.js');

const LIMIT = 128 * 1024;
const HELP = [
  'HOVLEM Agent OS — offline quote comparison',
  'Usage: node cli.js [--format table|json|csv|brief] [--lang en|zh] [FILE|-]',
  '',
  'Read one UTF-8 JSON project (maximum 128 KiB) from FILE or standard input.',
  '  -f, --format  Table (default), JSON analysis, English CSV or an AI brief',
  '  -l, --lang    English (en, default) or Traditional Chinese (zh) for table and brief',
  '  -h, --help    Show this help',
  '',
  'Examples:',
  '  node cli.js example.json',
  '  node cli.js --format brief --lang zh example.json',
  '  node cli.js --format json - < example.json'
].join('\n');

async function readProject(file) {
  const input = file === '-' ? process.stdin : createReadStream(file);
  const chunks = [];
  let size = 0;
  for await (const chunk of input) {
    size += chunk.length;
    if (size > LIMIT) throw new Error('Project exceeds the 128 KiB limit.');
    chunks.push(chunk);
  }
  if (!size) throw new Error('Empty input. Provide a project file or pipe JSON to stdin.');
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new Error('Expected a UTF-8 JSON project. See example.json for the input format.');
  }
}

// Keep pasted terminal escape codes and bidi controls out of interactive output.
function printable(value) {
  return String(value).replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu, ' ');
}

function table(project, lang) {
  const { rows, bestId, spread } = engine.analyze(project);
  const zh = lang === 'zh';
  const header = zh
    ? ['編號', '訂量', '超額', '總價 USD', '單件 USD', '餘裕天數', '準時', '供應商']
    : ['ID', 'Units', 'Extra', 'Total USD', 'USD/unit', 'Slack (d)', 'On time', 'Supplier'];
  const status = zh ? ['否', '是'] : ['No', 'Yes'];
  const values = rows.map((row, index) => [
    row.id, String(row.units), String(row.extra), row.total.toFixed(2), row.perUnit.toFixed(4),
    String(row.daysLeft), status[Number(row.eligible)], printable(project.quotes[index].name.trim())
  ]);

  // Only fixed labels, IDs and numbers need padding. Supplier names are last.
  const width = text => text.replace(/\p{Script=Han}/gu, '  ').length;
  const lines = [header, ...values];
  const widths = header.map((_, i) => Math.max(...lines.map(line => width(line[i]))));
  const formatted = lines.map(line => line.map((cell, i) => {
    if (i === header.length - 1) return cell;
    const pad = ' '.repeat(widths[i] - width(cell));
    return i === 0 ? cell + pad : pad + cell;
  }).join('  '));

  const winner = project.quotes.find(quote => quote.id === bestId);
  const summary = winner
    ? (zh ? '準時方案最低總價供應商' : 'Lowest on-time total') + ' — ' + printable(winner.name.trim()) + ' (' + bestId + ')'
    : (zh ? '沒有能準時到貨的方案。' : 'No quote meets the deadline.');
  const gap = spread === null ? '' : (zh ? '  準時方案價差 USD ' : '  On-time spread USD ') + spread.toFixed(2);
  return [
    printable(project.title.trim()) + '  |  ' + project.quantity + (zh ? ' 件，' : ' units, ') +
      project.deadline + (zh ? ' 天內到貨' : ' days to delivery'),
    '', ...formatted, '', summary + gap
  ].join('\n');
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      format: { type: 'string', short: 'f', default: 'table' },
      lang: { type: 'string', short: 'l', default: 'en' },
      help: { type: 'boolean', short: 'h' }
    }
  });
  if (values.help) return console.log(HELP);
  if (positionals.length > 1) throw new Error('Provide one project file at a time.');
  if (!['table', 'json', 'csv', 'brief'].includes(values.format)) {
    throw new Error('Use --format table, json, csv or brief.');
  }
  if (!['en', 'zh'].includes(values.lang)) throw new Error('Use --lang en or zh.');
  if (!positionals.length && process.stdin.isTTY) return console.log(HELP);
  const project = await readProject(positionals[0] ?? '-');
  let output;
  switch (values.format) {
    case 'json': output = JSON.stringify(engine.analyze(project), null, 2); break;
    case 'csv': output = engine.csv(project); break;
    case 'brief': output = engine.brief(project, values.lang); break;
    case 'table': output = table(project, values.lang); break;
  }
  process.stdout.write(output.endsWith('\n') ? output : output + '\n');
}

main().catch(error => {
  console.error('Error: ' + printable(error.message));
  process.exitCode = 1;
});
