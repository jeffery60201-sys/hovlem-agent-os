# Team review and local ERP · 多人覆核與模擬 ERP

Run from this directory with Node.js 24. No npm package, external account or live ERP credentials are required.

~~~sh
node --test core.test.js
~~~

[Workspaces and permissions](index.js) · [Tables and constraints](schema.sql) · [Local HTTP adapter](erp.js) · [Order validation](domain.js) · [Tests](core.test.js)

## Try the workflow

1. Enter a fresh demo as Jamie. Create PO-782 for 300 units of P-20 at US$5.20 and 200 units of P-21 at US$4.90.
2. Switch to Morgan. Review the two lines and the computed total of US$2,540. Approve, or reject with a note and create a corrected submission under the same PO.
3. Send the approved order to the simulator. P-20 goes from 1,000 to 700. P-21 goes from 800 to 600. A repeat request returns the same sales order ID with no additional deduction.
4. For separate logins, register an organization and add a member or reviewer. A creator cannot review their own order, even with an administrator account.

Only the demo supports role switching. It uses isolated sample accounts without passwords. Signing out deletes that demo workspace. Expired demo workspaces are removed when the next session is issued. Registered workspaces persist in the configured SQLite file.

## Embedding the store

~~~js
const { createStore } = require('./workbench/core');

async function example() {
  const store = createStore(':memory:');
  try {
    await store.startERP();
    const member = await store.demo();
    const order = await store.createOrder(member.token, {
      poNumber: 'PO-782',
      currency: 'USD',
      declaredTotal: '2540.00',
      items: [
        { sku: 'P-20', qty: 300, price: '5.20' },
        { sku: 'P-21', qty: 200, price: '4.90' }
      ]
    });
    const reviewer = await store.switchDemo(member.token, 'reviewer');
    await store.review(reviewer.token, order.id, 'approve', 'Checked both lines.');
    await store.sync(reviewer.token, order.id);
    return (await store.state(reviewer.token)).inventory;
  } finally {
    await store.close();
  }
}
~~~

All asynchronous operations reject with an error on failure. Validation, authorization and workflow errors have a numeric `status`. Map unexpected errors to a generic server error at the HTTP boundary.

| Operation | Result |
| --- | --- |
| `register({company,username,password})`, `login({company,username,password})` | Session token and public user profile. Registration creates the first administrator. |
| `demo()`, `switchDemo(token,role)` | Isolated practice session. Changing roles revokes the old token. |
| `user(token)`, `logout(token)` | Current identity or session revocation. |
| `addUser(token,{username,password,role})` | Admin creates a member or reviewer in their organization. |
| `addDocument(token,{title,text})` | Stores a plain-text SOP under a unique title within the current workspace. |
| `createOrder(token,{poNumber,items,declaredTotal})` | Pending order. Optional original total is checked against recalculated line values. |
| `review(token,id,decision,note)` | Reviewer or administrator submits `approve` or `reject`. The note is optional. |
| `sync(token,id)` | Any member can transmit a previously approved snapshot. |
| `state(token)` | User, team, documents, orders, stock and latest 100 audit events for that organization. |

## 設計與限制

- **帳號。** 公司名稱不分英文大小寫。使用者名稱只須在該公司內唯一。密碼長度為 10 至 128 字元，使用隨機鹽與 scrypt。工作階段有效 8 小時，資料庫只保存 token 摘要。
- **文件。** 每家公司最多 50 份文件。標題最多 120 字元，內容最多 100,000 字元，按 JavaScript 字串長度計算。所有成員均可讀取該公司的文件，請勿放入私密資料。
- **訂單。** 每張單接受 1 至 50 筆不同料號，每筆數量為 1 至 1,000,000 件。單價為 US$0.01 至 US$1,000,000，最多兩位小數。伺服器以美分重新計算總價，不接受客戶端指定的核准狀態。範例沒有額外費用、稅金或多幣別。原單另有費用時，請先釐清可比的金額。
- **內部 HTTP。** 模擬服務只監聽 127.0.0.1 隨機埠。啟動時產生單次服務憑證，另用工作階段摘要識別操作者。GET /v1/inventory 查庫存，POST /v1/sales-orders 送核准訂單。每家公司有獨立的模擬庫存。訂單防重、逐項扣庫、審核狀態和操作紀錄共用 SQLite 交易，任一料件不足就整筆回滾。
- **邊界。** 這是單一主機上的多人流程原型。SQLite 檔未加密，請存放於原始碼目錄外，避免使用真實客戶資料。實際導入前需另處理身分管理、資料備份與保存期限、連線保護及權限檢查。若改接獨立 ERP，需再設計外部冪等鍵與失敗重試對帳，不能依賴本機資料庫交易。
