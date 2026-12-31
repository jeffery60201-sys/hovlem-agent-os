// SPDX-License-Identifier: MIT
'use strict';

// Loopback only. A private per-process credential authenticates the workbench
// service, while the session digest resolves the actor and tenant on each call.
const http = require('node:http');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { once } = require('node:events');
const { problem } = require('./domain.js');

const host = '127.0.0.1';
const sizeLimit = 32768;

function safeError(error) {
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 500) {
    return { status: error.status, message: error.message };
  }
  return { status: 503, message: '模擬 ERP 暫時無法處理，請重新整理後再試。' };
}
async function jsonBody(request) {
  if (request.headers['content-type'] !== 'application/json') problem(415, '僅接受 JSON。');
  if (Number(request.headers['content-length']) > sizeLimit) problem(413, '內容過大。');
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > sizeLimit) problem(413, '內容過大。');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    problem(400, '無法讀取 JSON。');
  }
}

async function openERP({ postOrder, inventory }) {
  const credential = 'Bearer ' + randomBytes(32).toString('base64url');
  const expected = Buffer.from(credential);
  const server = http.createServer({ maxHeaderSize: 4096 }, async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Connection', 'close');
    try {
      const presented = Buffer.from(req.headers.authorization || '');
      if (presented.length !== expected.length || !timingSafeEqual(expected, presented)) {
        problem(401, '服務驗證失敗。');
      }
      const session = req.headers['x-session-digest'];
      if (typeof session !== 'string' || !/^[0-9a-f]{64}$/.test(session)) problem(401, '請重新登入。');
      if (req.method === 'GET' && req.url === '/v1/inventory') {
        res.end(JSON.stringify(inventory(session)));
      } else if (req.method === 'POST' && req.url === '/v1/sales-orders') {
        const body = await jsonBody(req);
        res.end(JSON.stringify(postOrder(session, body)));
      } else {
        problem(404, '無此路徑。');
      }
    } catch (error) {
      const { status, message } = safeError(error);
      res.statusCode = status;
      res.end(JSON.stringify({ message }));
    }
  });
  server.requestTimeout = 8000;
  server.headersTimeout = 5000;
  server.setTimeout(8000, socket => socket.destroy());
  server.listen(0, host);
  await once(server, 'listening');
  const { port } = server.address();

  // No URL or endpoint is accepted from a browser or another user.
  function call(session, payload) {
    return new Promise((resolve, reject) => {
      const body = payload === undefined ? null : Buffer.from(JSON.stringify(payload), 'utf8');
      const fail = () => reject(Object.assign(new Error('連線中斷，請重新整理後再試。'), { status: 503 }));
      const req = http.request({
        host, port, agent: false,
        method: body ? 'POST' : 'GET', path: body ? '/v1/sales-orders' : '/v1/inventory',
        headers: {
          Authorization: credential, 'X-Session-Digest': session, 'Content-Type': 'application/json',
          'Content-Length': body?.length || 0
        }
      }, response => {
        const chunks = [];
        let size = 0;
        response.on('error', fail);
        response.on('data', chunk => {
          size += chunk.length;
          if (size > sizeLimit) return response.destroy(new Error('Response too large'));
          chunks.push(chunk);
        });
        response.on('end', () => {
          let result;
          try { result = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
          catch { return fail(); }
          if (response.statusCode !== 200) {
            reject(Object.assign(new Error(result.message), { status: response.statusCode }));
          } else resolve(result);
        });
      });
      req.on('error', fail);
      req.setTimeout(5000, () => req.destroy(new Error('ERP timeout')));
      req.end(body);
    });
  }

  return {
    port,
    stock: session => call(session),
    submit: (session, payload) => call(session, payload),
    close: () => new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    })
  };
}

module.exports = { openERP };
