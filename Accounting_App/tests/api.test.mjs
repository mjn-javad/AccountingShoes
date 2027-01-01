import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.NODE_ENV = "test";
process.env.HESABYAR_ENV_FILE = ".env.test";
const testDataDir = mkdtempSync(join(tmpdir(), "solekeeper-api-mysql-test-"));
process.env.HESABYAR_DATA_DIR = testDataDir;
const database = await import(`../server/database.mjs?api-db=${Date.now()}`);
const api = await import(`../server/index.mjs?test=${Date.now()}`);

let server;
let origin;

before(async () => {
  await database.initializeDatabase();
  server = api.createApiServer();
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  origin = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(async () => database.resetDatabaseForTests());
after(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  await api.closeDatabase();
  await database.closeDatabase();
  rmSync(testDataDir, { recursive: true, force: true });
});

const request = (path, options = {}) => fetch(`${origin}${path}`, options);
const jsonRequest = (path, method, body, cookie) => request(path, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body) });
const sessionCookie = (response) => response.headers.get("set-cookie")?.split(";", 1)[0];
const emptyState = () => ({ products: [], customers: [], suppliers: [], sales: [], heldSales: [], expenses: [], purchaseInvoices: [], stockBatches: [], stockMovements: [], transactions: [], checks: [], employees: [], stockAudits: [], cashCloses: [], purchases: [], settings: { storeName: "فروشگاه آزمون" } });

async function login(username = "admin", password = "123456") {
  const response = await jsonRequest("/api/auth/login", "POST", { username, password });
  return { response, cookie: sessionCookie(response) };
}

test("authenticates, saves state and reports revision conflicts", async () => {
  assert.equal((await request("/api/state")).status, 401);
  assert.equal((await login("admin", "wrong")).response.status, 401);
  const { response: loginResponse, cookie } = await login("ADMIN", "123456");
  assert.equal(loginResponse.status, 200);
  assert.ok(cookie?.startsWith("hesabyar_session="));
  assert.match(loginResponse.headers.get("set-cookie") || "", /HttpOnly/i);

  const initial = await request("/api/state", { headers: { Cookie: cookie } });
  const initialBody = await initial.json();
  assert.equal(initialBody.empty, true);
  assert.equal(initialBody.revision, 0);

  const state = emptyState();
  state.products = [{ id: 11, barcode: "a", name: "اول", category: "آزمون", stock: 1, buyPrice: 5, sellPrice: 10, minStock: 0 }];
  const saved = await jsonRequest("/api/state", "PUT", { state, expectedRevision: 0 }, cookie);
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).revision, 1);
  const stale = await jsonRequest("/api/state", "PUT", { state, expectedRevision: 0 }, cookie);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error, "STATE_CONFLICT");
});

test("customer statement carries the opening balance and serves a dated PDF", async () => {
  const { cookie } = await login();
  const state = emptyState();
  state.customers = [{ id: "c1", name: "Statement test", debt: 250, totalBuy: 550 }];
  state.sales = [
    { id: "older", customerId: "c1", date: "2026-11-20", items: [{ id: "old-item", name: "Returned shoe", qty: 1, price: 300 }], total: 300, paid: 0, returnedTotal: 300,
      returnRecords: [{ id: "r1", productId: "old-shoe", productName: "Returned shoe", date: "2026-12-02", qty: 1, amount: 300 }] },
    { id: "kept", customerId: "c1", date: "2026-12-01", items: [{ id: "kept-item", name: "Kept shoe", qty: 1, price: 250 }], total: 250, paid: 0 },
  ];
  state.accountPayments = [{ id: "p1", customerId: "c1", paidAt: "2026-12-03", amount: 300, allocatedAmount: 0, creditAmount: 0 }];
  const invalid = structuredClone(state);
  invalid.sales[1].items[0].qty = 2;
  assert.equal((await jsonRequest("/api/state", "PUT", { state: invalid, expectedRevision: 0 }, cookie)).status, 400);
  const saved = await jsonRequest("/api/state", "PUT", { state, expectedRevision: 0 }, cookie);
  assert.equal(saved.status, 200, await saved.clone().text());
  const path = "/api/customers/c1/statement";
  const dates = "?from=2026-12-01&to=2026-12-31";
  const r = await request(path + dates, { headers: { Cookie: cookie } });
  assert.equal(r.status, 200);
  const result = await r.json();
  assert.deepEqual([result.opening, result.goods, result.payments, result.balance], [300, -50, 300, -50]);
  const pdf = await request(path + ".pdf" + dates, { headers: { Cookie: cookie } });
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get("content-type"), /application\/pdf/);
});

test("preserves role boundaries and returns structured errors", async () => {
  const { cookie: managerCookie } = await login();
  const created = await jsonRequest("/api/users", "POST", { username: "cashier", displayName: "صندوق‌دار آزمون", role: "cashier", password: "cashier-123" }, managerCookie);
  assert.equal(created.status, 201);
  const { id: cashierId } = await created.json();
  const duplicate = await jsonRequest("/api/users", "POST", { username: "cashier", displayName: "تکراری", role: "cashier", password: "cashier-123" }, managerCookie);
  assert.equal(duplicate.status, 409);
  assert.equal((await duplicate.json()).error, "USERNAME_EXISTS");

  const { cookie: cashierCookie } = await login("cashier", "cashier-123");
  const current = await request("/api/state", { headers: { Cookie: cashierCookie } });
  const currentBody = await current.json();
  const state = currentBody.state;
  state.settings = { storeName: "فروشگاه آزمون" };
  state.customers = [{ id: 7, name: "مشتری", phone: "", debt: 0, totalBuy: 0 }];
  state.transactions = [{ id: 8, date: "2026-11-27", party: "customer", partyId: 7, amount: 100, note: "دریافت" }];
  state.heldSales = [{ id: 10, heldAt: "2026-11-27T10:00:00Z", label: "فاکتور موقت", items: [], customerId: 0, payment: "کارت", discount: 0, cash: 0, card: 0, note: "", cashier: "صندوق‌دار" }];
  state.expenses = [{ id: 9, date: "2026-11-27", title: "غیرمجاز", category: "سایر", amount: 1 }];
  assert.equal((await jsonRequest("/api/state", "PUT", { state, expectedRevision: currentBody.revision }, cashierCookie)).status, 200);

  const managerState = await request("/api/state", { headers: { Cookie: managerCookie } });
  const managerBody = await managerState.json();
  assert.equal(managerBody.state.transactions.length, 1);
  assert.equal(managerBody.state.heldSales.length, 1);
  assert.equal(managerBody.state.expenses.length, 0);
  assert.equal((await jsonRequest(`/api/users/${cashierId}`, "PUT", { active: false }, managerCookie)).status, 200);
  assert.equal((await request("/api/auth/me", { headers: { Cookie: cashierCookie } })).status, 401);

  const malformed = await request("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{" });
  assert.equal(malformed.status, 400);
  const errorBody = await malformed.json();
  assert.equal(errorBody.error, "INVALID_JSON");
  assert.ok(errorBody.requestId);
});
