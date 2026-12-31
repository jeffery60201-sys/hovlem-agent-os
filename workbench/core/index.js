// SPDX-License-Identifier: MIT
'use strict';

const { DatabaseSync } = require('node:sqlite');
const { randomUUID: uuid, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { problem, label, passwordHash, digest, normalizeOrder } = require('./domain.js');
const { openERP } = require('./erp.js');

const lifetime = 8 * 60 * 60 * 1000;
const iso = () => new Date().toISOString();
const roles = ['member', 'reviewer'];

function createStore(dbPath = ':memory:') {
  const db = new DatabaseSync(dbPath);
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args).map(r => ({ ...r }));
  let erpPromise;
  let closed = false;

  // Only short synchronous SQLite operations occur inside this boundary.
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function log(actor, action, detail) {
    run('INSERT INTO audit (tenant,actor,action,detail,at) VALUES (?,?,?,?,?)',
      actor.tenant, actor.username, action, detail, iso());
  }
  function publicUser({ id, company, username, role, demo }) {
    return { id, company, username, role, demo: Boolean(demo) };
  }
  const userSQL = 'SELECT u.id, u.tenant, t.name AS company, t.demo, u.username, u.role ' +
    'FROM users u JOIN tenants t ON t.id = u.tenant ';
  function resolveSession(key) {
    const actor = get(userSQL + 'JOIN sessions s ON s.actor=u.id WHERE s.digest=? AND s.expires>?',
      key, Date.now());
    if (!actor) problem(401, '工作階段已失效，請重新登入。');
    return actor;
  }
  function principal(token) {
    return resolveSession(digest(token));
  }
  function issue(actor) {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    run('DELETE FROM sessions WHERE expires<=?', now);
    run('INSERT INTO sessions (digest,actor,expires) VALUES (?,?,?)', digest(token), actor.id, now + lifetime);
    // Demo workspaces have no passwords. Expired, unreachable samples are disposable.
    run('DELETE FROM tenants WHERE demo=1 AND NOT EXISTS (' +
      'SELECT 1 FROM users u JOIN sessions s ON s.actor=u.id WHERE u.tenant=tenants.id)');
    log(actor, 'login', actor.role);
    return { token, user: publicUser(actor) };
  }
  function newTenant(name, demo) {
    const tenant = uuid();
    if (get('SELECT 1 FROM tenants WHERE canonical=?', name.toLowerCase())) problem(409, '公司名稱已使用。');
    run('INSERT INTO tenants (id,name,canonical,demo) VALUES (?,?,?,?)', tenant, name, name.toLowerCase(), Number(demo));
    run("INSERT INTO inventory VALUES (?, 'P-20', 1000), (?, 'P-21', 800)", tenant, tenant);
    return tenant;
  }
  function insertUser(tenant, username, role, hash) {
    const id = uuid();
    if (get('SELECT 1 FROM users WHERE tenant=? AND canonical=?', tenant, username.toLowerCase())) {
      problem(409, '此帳號已經存在。');
    }
    run('INSERT INTO users (id,tenant,username,canonical,role,password) VALUES (?,?,?,?,?,?)',
      id, tenant, username, username.toLowerCase(), role, hash);
    return get(userSQL + 'WHERE u.tenant=? AND u.id=?', tenant, id);
  }
  async function register(input) {
    const company = label(input?.company, '公司名稱', 80);
    const username = label(input.username, '帳號', 64);
    const hash = await passwordHash(input.password);
    return transaction(() => {
      const tenant = newTenant(company, false);
      const actor = insertUser(tenant, username, 'admin', hash);
      log(actor, 'register', company);
      return issue(actor);
    });
  }
  async function login(input) {
    const company = label(input?.company, '公司名稱', 80);
    const username = label(input.username, '帳號', 64);
    const row = get('SELECT u.id,u.password FROM tenants t JOIN users u ON t.id=u.tenant ' +
      'WHERE t.demo=0 AND t.canonical=? AND u.canonical=?', company.toLowerCase(), username.toLowerCase());
    // Do the password derivation even if the supplied workspace or user is unknown.
    const ok = await passwordHash(input.password, row?.password);
    if (!row || ok !== true) problem(401, '公司、帳號或密碼不正確。');
    return transaction(() => issue(get(userSQL + 'WHERE u.id=?', row.id)));
  }
  async function demo() {
    return transaction(() => {
      const tenant = newTenant('Demo ' + randomBytes(8).toString('hex'), true);
      const member = insertUser(tenant, 'Jamie', 'member', null);
      insertUser(tenant, 'Morgan', 'reviewer', null);
      log(member, 'demo', '建立獨立示範空間');
      return issue(member);
    });
  }
  async function switchDemo(token, role) {
    return transaction(() => {
      const actor = principal(token);
      if (!actor.demo) problem(403, '僅示範空間可切換角色。');
      if (!roles.includes(role)) problem(400, '示範角色無效。');
      const next = get(userSQL + 'WHERE u.tenant=? AND u.role=?', actor.tenant, role);
      log(actor, 'switch-demo', role);
      run('DELETE FROM sessions WHERE digest=?', digest(token));
      return issue(next);
    });
  }
  async function logout(token) {
    return transaction(() => {
      const actor = principal(token);
      run('DELETE FROM sessions WHERE digest=?', digest(token));
      log(actor, 'logout', actor.role);
      if (actor.demo) run('DELETE FROM tenants WHERE id=? AND demo=1', actor.tenant);
      return { ok: true };
    });
  }
  async function addUser(token, input) {
    const actor = principal(token);
    if (actor.role !== 'admin') problem(403, '只有管理員可建立帳號。');
    const role = input?.role;
    if (!roles.includes(role)) problem(400, '請選擇業務或覆核角色。');
    const username = label(input.username, '帳號', 64);
    const hash = await passwordHash(input.password);
    return transaction(() => {
      const current = principal(token);
      if (current.role !== 'admin') problem(403, '權限不足。');
      const added = insertUser(current.tenant, username, role, hash);
      log(current, 'add-user', username + ' / ' + role);
      return publicUser(added);
    });
  }
  async function addDocument(token, input) {
    const actor = principal(token);
    const title = label(input?.title, '文件名稱', 120);
    if (typeof input.text !== 'string' || input.text.length > 100000 ||
        !input.text.trim() || input.text.includes('\0')) {
      problem(400, '文件內容須為 1 至 100,000 字元的純文字。');
    }
    const text = input.text.trim();
    return transaction(() => {
      if (get('SELECT count(*) AS n FROM documents WHERE tenant=?', actor.tenant).n >= 50) {
        problem(409, '每家企業最多 50 份文件。');
      }
      if (get('SELECT 1 FROM documents WHERE tenant=? AND title=?', actor.tenant, title)) {
        problem(409, '已有相同名稱的文件，請標明新版本。');
      }
      const id = uuid();
      run('INSERT INTO documents (id,tenant,title,body) VALUES (?,?,?,?)', id, actor.tenant, title, text);
      log(actor, 'add-document', title);
      return { id, title, text };
    });
  }
  const orderSQL = 'SELECT o.id,o.po AS poNumber,o.items,o.cents,o.status,o.created AS createdAt,' +
    'c.username AS createdBy,r.username AS reviewedBy,o.note,s.id AS erpId ' +
    'FROM orders o JOIN users c ON c.id=o.creator AND c.tenant=o.tenant ' +
    'LEFT JOIN users r ON r.id=o.reviewer AND r.tenant=o.tenant ' +
    'LEFT JOIN sales s ON s.order_id=o.id AND s.tenant=o.tenant WHERE o.tenant=? ';
  function view({ cents, items, ...row }) {
    return { ...row, items: JSON.parse(items), total: cents / 100 };
  }
  function order(actor, id) {
    if (typeof id !== 'string' || id.length !== 36) problem(404, '找不到訂單。');
    const row = get(orderSQL + 'AND o.id=?', actor.tenant, id);
    if (!row) problem(404, '找不到訂單。');
    return view(row);
  }
  async function createOrder(token, input) {
    const actor = principal(token);
    const { poNumber, items, totalCents } = normalizeOrder(input);
    return transaction(() => {
      if (get("SELECT 1 FROM orders WHERE tenant=? AND po=? AND status<>'rejected'", actor.tenant, poNumber)) {
        problem(409, '已存在相同 PO，請勿重複建單。');
      }
      const id = uuid();
      run("INSERT INTO orders (id,tenant,po,items,cents,creator,status,created) VALUES (?,?,?,?,?,?,'pending',?)",
        id, actor.tenant, poNumber, JSON.stringify(items), totalCents, actor.id, iso());
      log(actor, 'create-order', poNumber);
      return order(actor, id);
    });
  }
  async function review(token, id, decision, note = '') {
    return transaction(() => {
      const actor = principal(token);
      if (!['admin', 'reviewer'].includes(actor.role)) problem(403, '僅管理員和覆核人員能審核。');
      const original = order(actor, id);
      if (original.status !== 'pending') problem(409, '此單已經審核。');
      if (original.createdBy === actor.username) problem(403, '不可審核自己建立的訂單。');
      if (!['approve', 'reject'].includes(decision)) problem(400, '請選擇核准或退回。');
      if (typeof note !== 'string' || note.length > 500 || note.includes('\0')) problem(400, '審核註記最多 500 字。');
      const status = decision === 'approve' ? 'approved' : 'rejected';
      run('UPDATE orders SET status=?,reviewer=?,note=? WHERE tenant=? AND id=?',
        status, actor.id, note.trim(), actor.tenant, id);
      log(actor, decision, original.poNumber);
      return order(actor, id);
    });
  }
  function inventory(key) {
    const actor = resolveSession(key);
    return all('SELECT sku,qty FROM inventory WHERE tenant=? ORDER BY sku', actor.tenant);
  }

  // Check the approved snapshot again at the API boundary. The simulator shares
  // the store so the sales record, inventory and audit entry commit atomically.
  function postOrder(key, payload) {
    return transaction(() => {
      const actor = resolveSession(key);
      const current = order(actor, payload?.id);
      if (current.status === 'synced') return current;
      if (current.status !== 'approved') problem(409, '僅可傳送已核准的訂單。');
      if (payload.poNumber !== current.poNumber || JSON.stringify(payload.items) !== JSON.stringify(current.items)) {
        problem(409, '資料與核准版本不同，請重新確認。');
      }
      for (const item of current.items) {
        const result = run('UPDATE inventory SET qty=qty-? WHERE tenant=? AND sku=? AND qty>=?',
          item.qty, actor.tenant, item.sku, item.qty);
        if (result.changes !== 1) problem(409, '模擬 ERP 找不到料號或庫存不足。請檢查 ' + item.sku + '。');
      }
      const sale = 'SO-' + uuid();
      run('INSERT INTO sales (id,tenant,order_id,po) VALUES (?,?,?,?)',
        sale, actor.tenant, current.id, current.poNumber);
      run("UPDATE orders SET status='synced' WHERE tenant=? AND id=?", actor.tenant, current.id);
      log(actor, 'sync-erp', current.poNumber + ' / ' + sale);
      return order(actor, current.id);
    });
  }
  async function startERP() {
    if (closed) problem(503, '工作台已關閉。');
    if (!erpPromise) {
      erpPromise = openERP({ postOrder, inventory }).catch(error => {
        erpPromise = undefined;
        throw error;
      });
    }
    return erpPromise;
  }
  async function sync(token, id) {
    const actor = principal(token);
    const row = order(actor, id);
    if (!['approved','synced'].includes(row.status)) problem(409, '請先核准訂單。');
    const erp = await startERP();
    try {
      return await erp.submit(digest(token), { id, poNumber: row.poNumber, items: row.items });
    } catch (error) {
      if (!closed) log(actor, 'sync-error', row.poNumber);
      throw error;
    }
  }
  async function state(token) {
    const key = digest(token);
    resolveSession(key);
    const stock = await (await startERP()).stock(key);
    const actor = resolveSession(key);
    return {
      user: publicUser(actor),
      users: all(userSQL + 'WHERE u.tenant=? ORDER BY u.rowid', actor.tenant).map(publicUser),
      documents: all('SELECT id,title,body AS text FROM documents WHERE tenant=? ORDER BY rowid DESC', actor.tenant),
      orders: all(orderSQL + 'ORDER BY o.rowid DESC', actor.tenant).map(view),
      audit: all('SELECT at,actor,action,detail FROM audit WHERE tenant=? ORDER BY seq DESC LIMIT 100', actor.tenant),
      inventory: stock
    };
  }
  async function close() {
    if (closed) return;
    closed = true;
    try {
      if (erpPromise) await (await erpPromise).close();
    } finally {
      db.close();
    }
  }
  return {
    register, login, logout, demo, switchDemo, addUser, addDocument,
    user: async token => publicUser(principal(token)),
    createOrder, review, sync, state,
    startERP: async () => ({ port: (await startERP()).port }), close
  };
}

module.exports = { createStore };
