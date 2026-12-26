import test, { after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.NODE_ENV = "test";
process.env.HESABYAR_ENV_FILE = ".env.test";
const testDataDir = mkdtempSync(join(tmpdir(), "solekeeper-mysql-test-"));
process.env.HESABYAR_DATA_DIR = testDataDir;
const database = await import(`../server/database.mjs?test=${Date.now()}`);

beforeEach(async () => database.resetDatabaseForTests());
after(async () => { await database.closeDatabase(); rmSync(testDataDir, { recursive: true, force: true }); });

const emptyState = () => ({
  products: [], customers: [], suppliers: [], sales: [], heldSales: [], expenses: [], purchaseInvoices: [],
  stockBatches: [], stockMovements: [], transactions: [], checks: [], employees: [], stockAudits: [],
  cashCloses: [], purchases: [], settings: { storeName: "فروشگاه آزمون" },
});

test("creates the MySQL schema and default manager", async () => {
  const tables = (await database.query("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE()")).rows.map((row) => row.TABLE_NAME || row.table_name);
  assert.ok(tables.includes("sales"));
  assert.ok(tables.includes("held_sales"));
  assert.ok(tables.includes("system_errors"));
  const admin = (await database.query("SELECT username,password_hash FROM users WHERE username='admin'")).rows[0];
  assert.ok(admin);
  assert.equal(database.verifyPassword("123456", admin.password_hash), true);
  assert.equal(database.verifyPassword("wrong", admin.password_hash), false);
});

test("saves state transactionally and rejects stale revisions", async () => {
  const state = emptyState();
  state.products = [
    { id: 1, barcode: "6261", name: "کالای اول", category: "آزمون", stock: 4, buyPrice: 9000, sellPrice: 12000, minStock: 1 },
    { id: 2, barcode: "6262", name: "کالای دوم", category: "آزمون", stock: 2, buyPrice: 10000, sellPrice: 15000, minStock: 1 },
  ];
  state.heldSales = [{ id: 3, heldAt: "2026-11-27T10:00:00Z", label: "مشتری موقت", items: [], customerId: 0, payment: "کارت", discount: 0, cash: 0, card: 0, note: "", cashier: "مدیر" }];
  state.customers = [{ id: 4, name: "مشتری نسیه", phone: "09120000000", debt: 12000, totalBuy: 12000, creditDays: 45, unallocatedDebt: 0 }];
  state.sales = [{ id: 5, date: "2026-11-01", dueDate: "2026-12-16", customerId: 4, customerName: "مشتری نسیه", total: 12000, payment: "نسیه", creditPaid: 12000, debtBalance: 7000, pricingPrincipalBalance: 6000, debtAdjustments: [{ id: 6, date: "2026-11-20T10:00:00Z", previousBalance: 6000, newBalance: 7000, difference: 1000, mode: "market", minimumAgeDays: 30, note: "آزمون", operator: "مدیر", originalGoodsValue: 12000, currentGoodsValue: 14000, principalBalance: 6000 }], items: [{ productId: 1, name: "کالای اول", qty: 1, price: 12000, buyPrice: 9000, unit: "عدد" }] }];
  state.transactions = [{ id: 7, date: "2026-11-21", party: "customer", partyId: 4, amount: 5000, allocations: [{ kind: "invoice", invoiceId: 5, amount: 5000, balanceBefore: 12000, balanceAfter: 7000 }] }];
  const saved = await database.saveState(state, 1, 0);
  assert.equal(saved.revision, 1);
  const loaded = await database.loadState();
  assert.deepEqual(loaded.products.map((product) => product.name), ["کالای اول", "کالای دوم"]);
  assert.equal(loaded.heldSales[0].label, "مشتری موقت");
  assert.equal(loaded.customers[0].creditDays, 45);
  assert.equal(loaded.sales[0].dueDate, "2026-12-16");
  assert.equal(loaded.sales[0].debtBalance, 7000);
  assert.equal(loaded.sales[0].pricingPrincipalBalance, 6000);
  assert.equal(loaded.sales[0].debtAdjustments[0].previousBalance, 6000);
  assert.equal(loaded.transactions[0].allocations[0].invoiceId, 5);
  assert.equal(loaded.databaseMeta.engine, "MySQL");
  assert.equal(database.hasStoreData(loaded), true);
  await assert.rejects(database.saveState(state, 1, 0), (error) => error.code === "STATE_CONFLICT");
});

test("preserves Telegram delivery when a stale browser state is saved", async () => {
  const state = emptyState();
  state.notifications = [{
    id: "notification-1",
    telegramId: "123456",
    channel: "telegram",
    message: "Invoice created",
    sentAt: "2026-12-26T19:35:00.000Z",
    delivered: false,
  }];

  await database.saveState(state, 1, 0);
  await database.query("UPDATE customer_notifications SET delivered=TRUE WHERE id=?", ["notification-1"]);

  // Simulate a browser that loaded the state before the Telegram worker sent
  // the message, then saves an unrelated change with delivered still false.
  state.settings.storeName = "Updated store";
  await database.saveState(state, 1, 1);

  const row = (await database.query("SELECT delivered FROM customer_notifications WHERE id=?", ["notification-1"])).rows[0];
  assert.equal(Boolean(row.delivered), true);
  const loaded = await database.loadState();
  assert.equal(loaded.notifications[0].delivered, true);
});

test("rejects duplicate ids, barcodes and invalid financial values", () => {
  const base = emptyState();
  const duplicateBarcode = { ...base, products: [
    { id: 1, barcode: "same", name: "اول", stock: 1, buyPrice: 1, sellPrice: 2, minStock: 0 },
    { id: 2, barcode: "same", name: "دوم", stock: 1, buyPrice: 1, sellPrice: 2, minStock: 0 },
  ] };
  assert.equal(database.validateState(duplicateBarcode).ok, false);
  assert.equal(database.validateState({ ...base, customers: [{ id: 1 }, { id: 1 }] }).ok, false);
  assert.equal(database.validateState({ ...base, customers: [{ id: 1, name: "مشتری", debt: 0, totalBuy: 0, creditDays: 500 }] }).ok, false);
  assert.equal(database.validateState({ ...base, customers: [{ id: 1, name: "مشتری", debt: 0, totalBuy: 0, unallocatedDebt: -1 }] }).ok, false);
  assert.equal(database.validateState({ ...base, sales: [{ id: 1, total: 1, debtBalance: -1, items: [] }] }).ok, false);
  assert.equal(database.validateState({ ...base, sales: [{ id: 1, total: 1, debtBalance: 1, debtAdjustments: [{ previousBalance: 2, newBalance: 1, difference: -1 }], items: [] }] }).ok, true);
  assert.equal(database.validateState({ ...base, transactions: [{ id: 1, amount: 1, allocations: [{ kind: "invoice", amount: 1, balanceBefore: 1, balanceAfter: 0 }] }] }).ok, false);
  assert.equal(database.validateState({ ...base, products: [{ id: 1, barcode: "x", name: "کالا", stock: -1, buyPrice: 1, sellPrice: 2, minStock: 0 }] }).ok, false);
});

test("creates a valid MySQL SQL backup", async () => {
  const backup = await database.createBackup("test-mysql");
  assert.match(readFileSync(backup.target, "utf8"), /CREATE TABLE/i);
});
