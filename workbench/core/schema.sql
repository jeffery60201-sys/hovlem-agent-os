-- SPDX-License-Identifier: MIT
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 3000;
PRAGMA trusted_schema = OFF;

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  canonical TEXT NOT NULL UNIQUE,
  demo INTEGER NOT NULL CHECK(demo IN (0,1))
) STRICT;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  canonical TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','reviewer','member')),
  password TEXT,
  UNIQUE(tenant,canonical),
  UNIQUE(tenant,id)
) STRICT;

CREATE TABLE IF NOT EXISTS sessions (
  digest TEXT PRIMARY KEY,
  actor TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  tenant TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  UNIQUE(tenant,title)
) STRICT;

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  tenant TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  po TEXT NOT NULL,
  items TEXT NOT NULL,
  cents INTEGER NOT NULL CHECK(cents > 0),
  creator TEXT NOT NULL,
  reviewer TEXT,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','synced')),
  created TEXT NOT NULL,
  FOREIGN KEY(tenant,creator) REFERENCES users(tenant,id),
  FOREIGN KEY(tenant,reviewer) REFERENCES users(tenant,id),
  CHECK((status='pending') = (reviewer IS NULL)),
  CHECK(creator <> reviewer),
  UNIQUE(tenant,id)
) STRICT;

-- A rejected submission may be corrected and resubmitted as a new row.
CREATE UNIQUE INDEX IF NOT EXISTS open_po ON orders(tenant,po) WHERE status <> 'rejected';

CREATE TABLE IF NOT EXISTS inventory (
  tenant TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK(qty >= 0),
  PRIMARY KEY(tenant,sku)
) STRICT;

CREATE TABLE IF NOT EXISTS sales (
  id TEXT PRIMARY KEY,
  tenant TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  po TEXT NOT NULL,
  FOREIGN KEY(tenant,order_id) REFERENCES orders(tenant,id),
  UNIQUE(tenant,order_id),
  UNIQUE(tenant,po)
) STRICT;

CREATE TABLE IF NOT EXISTS audit (
  seq INTEGER PRIMARY KEY,
  tenant TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  at TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS audit_time ON audit(tenant,seq);
