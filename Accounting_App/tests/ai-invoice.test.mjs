import test, { after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.NODE_ENV = "test";
process.env.HESABYAR_ENV_FILE = ".env.test";
const testDataDir = mkdtempSync(join(tmpdir(), "solekeeper-ai-test-"));
process.env.HESABYAR_DATA_DIR = testDataDir;
const database = await import(`../server/database.mjs?ai-test=${Date.now()}`);
const { guardAiSql, runAiDatabaseQuery, resolveExtractedInvoice } =
  await import(`../server/ai-agent.mjs?ai-test=${Date.now()}`);
const { createInvoiceFromAiDraft } = await import(
  `../server/invoice-service.mjs?ai-test=${Date.now()}`
);

beforeEach(async () => database.resetDatabaseForTests());
after(async () => {
  await database.closeDatabase();
  rmSync(testDataDir, { recursive: true, force: true });
});

const emptyState = () => ({
  products: [],
  customers: [],
  suppliers: [],
  sales: [],
  heldSales: [],
  expenses: [],
  purchaseInvoices: [],
  stockBatches: [],
  stockMovements: [],
  transactions: [],
  checks: [],
  employees: [],
  stockAudits: [],
  cashCloses: [],
  purchases: [],
  telegramCustomers: [],
  notifications: [],
  reminderCampaigns: [],
  settings: { storeName: "AI test store" },
});

test("AI SQL guard allows only capped reads from safe views", () => {
  assert.equal(
    guardAiSql("SELECT id,code,color FROM ai_products WHERE code='2006'"),
    "SELECT id,code,color FROM ai_products WHERE code='2006' LIMIT 20",
  );
  assert.equal(
    guardAiSql("SELECT id,name FROM ai_customers LIMIT 500"),
    "SELECT id,name FROM ai_customers LIMIT 20",
  );
  for (const sql of [
    "SELECT * FROM products",
    "DELETE FROM ai_products",
    "SELECT * FROM ai_products; DROP TABLE products",
    "SELECT * FROM ai_products UNION SELECT * FROM ai_customers",
    "SELECT * FROM ai_products WHERE id IN (SELECT id FROM products)",
    "SELECT * FROM information_schema.tables",
  ])
    assert.throws(() => guardAiSql(sql));
});

test("AI views expose searchable customer and code/color product data", async () => {
  const state = emptyState();
  state.customers = [
    {
      id: "customer-1",
      name: "Ali Hosseini",
      telegramId: "123",
      debt: 0,
      totalBuy: 0,
    },
  ];
  state.products = [
    {
      id: "shoe-blue",
      code: "2006",
      name: "Suede",
      brand: "Diorq",
      color: "Blue",
      sellPrice: 350,
    },
    {
      id: "shoe-red",
      code: "2006",
      name: "Suede",
      brand: "Diorq",
      color: "Red",
      sellPrice: 340,
    },
  ];
  await database.saveState(state, 1, 0);
  const products = await runAiDatabaseQuery(
    "SELECT id,code,brand,color,sell_price FROM ai_products WHERE code='2006' ORDER BY color",
  );
  assert.deepEqual(
    products.rows.map((row) => row.color),
    ["Blue", "Red"],
  );
  const customers = await runAiDatabaseQuery(
    "SELECT id,name FROM ai_customers WHERE name LIKE '%Hosseini%'",
  );
  assert.equal(customers.rows[0].name, "Ali Hosseini");
});

test("one-call extraction is resolved locally by customer and code/color", async () => {
  const state = emptyState();
  state.customers = [
    {
      id: "customer-1",
      name: "Ali Hosseini",
      telegramId: "123",
      debt: 0,
      totalBuy: 0,
    },
  ];
  state.products = [
    {
      id: "shoe-blue",
      code: "2006",
      name: "Suede",
      brand: "Diorq",
      color: "Blue",
      sellPrice: 350,
    },
    {
      id: "shoe-red",
      code: "2006",
      name: "Suede",
      brand: "Diorq",
      color: "Red",
      sellPrice: 340,
    },
  ];
  await database.saveState(state, 1, 0);
  const draft = await resolveExtractedInvoice({
    customerName: "Ali Hosseini",
    items: [
      {
        code: "۲۰۰۶",
        color: "آبی",
        size: "۴۲",
        quantity: "۱",
        unitPrice: "۳۲۰",
      },
    ],
    paidInFull: false,
    finalNegotiatedPrice: true,
    deliveredByDriver: false,
    driverDetails: "",
    confidence: 0.96,
  });
  assert.equal(draft.status, "ready");
  assert.equal(draft.customer.id, "customer-1");
  assert.equal(draft.items[0].productId, "shoe-blue");
  assert.equal(draft.items[0].size, "42");
  assert.equal(draft.items[0].unitPrice, 320);
});

test("local resolution asks for mandatory fields without querying AI again", async () => {
  const state = emptyState();
  state.customers = [
    {
      id: "customer-1",
      name: "Ali Hosseini",
      telegramId: "123",
      debt: 0,
      totalBuy: 0,
    },
  ];
  await database.saveState(state, 1, 0);
  const draft = await resolveExtractedInvoice({
    customerName: "Ali Hosseini",
    items: [
      { code: "2006", color: "Blue", size: "", quantity: 1, unitPrice: -1 },
    ],
    paidInFull: false,
    finalNegotiatedPrice: false,
    deliveredByDriver: false,
    driverDetails: "",
    confidence: 0.8,
  });
  assert.equal(draft.status, "needs_information");
  assert.deepEqual(draft.missingFields, ["size", "price"]);
});

test("Persian surname matches a Latin customer before missing item fields are reported", async () => {
  const state = emptyState();
  state.customers = [
    {
      id: "customer-1",
      name: "Javad Norouzi",
      code: "C12",
      telegramId: "123",
      debt: 0,
      totalBuy: 0,
    },
  ];
  await database.saveState(state, 1, 0);
  const draft = await resolveExtractedInvoice({
    customerName: "نوروزی",
    customerNameLatin: "Norouzi",
    items: [
      { code: "2006", color: "Blue", size: "", quantity: 1, unitPrice: 320 },
    ],
    paidInFull: false,
    finalNegotiatedPrice: true,
    deliveredByDriver: false,
    driverDetails: "",
    confidence: 0.92,
  });
  assert.equal(draft.status, "needs_information");
  assert.equal(draft.customer.name, "Javad Norouzi");
  assert.deepEqual(draft.missingFields, ["size"]);
  assert.equal(draft.extraction.customerName, "نوروزی");
  assert.equal(draft.extraction.items[0].code, "2006");
  assert.equal(draft.extraction.items[0].color, "Blue");
  assert.equal(draft.extraction.items[0].unitPrice, 320);
  const byCode = await resolveExtractedInvoice({
    ...draft.extraction, customerName: "C۱۲", customerNameLatin: "",
  });
  assert.equal(byCode.customer.id, "customer-1");
});

test("confirmed AI draft registers one invoice, debt and Telegram notice", async () => {
  const state = emptyState();
  state.customers = [
    {
      id: "customer-1",
      name: "Ali Hosseini",
      telegramId: "123",
      debt: 0,
      totalBuy: 0,
    },
  ];
  state.products = [
    {
      id: "shoe-blue",
      code: "2006",
      name: "Suede",
      brand: "Diorq",
      color: "Blue",
      sellPrice: 350,
    },
  ];
  await database.saveState(state, 1, 0);
  const draft = {
    commandId: "command-1",
    status: "ready",
    customer: { id: "customer-1", name: "Ali Hosseini" },
    items: [
      {
        productId: "shoe-blue",
        code: "2006",
        name: "Suede",
        brand: "Diorq",
        color: "Blue",
        size: "42",
        quantity: 1,
        unitPrice: 320,
      },
    ],
    paidInFull: false,
    finalNegotiatedPrice: true,
    deliveredByDriver: false,
    driverDetails: "",
  };
  await assert.rejects(createInvoiceFromAiDraft({
    ...draft, items: [{ ...draft.items[0], quantity: 2 }],
  }, 1), /separate invoice/);
  const created = await createInvoiceFromAiDraft(draft, 1);
  assert.equal(created.duplicate, false);
  const duplicate = await createInvoiceFromAiDraft(draft, 1);
  assert.equal(duplicate.duplicate, true);
  const loaded = await database.loadState();
  assert.equal(loaded.sales.length, 1);
  assert.equal(loaded.sales[0].items[0].size, "42");
  assert.equal(loaded.customers[0].debt, 320);
  assert.equal(loaded.notifications.length, 1);
});
