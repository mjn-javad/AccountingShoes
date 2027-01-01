import test from "node:test";
import assert from "node:assert/strict";
import { buildCustomerDays, readCustomerJournal } from "../server/customer-journal.mjs";
import { invoiceItemFields, planAccountPayment } from "../lib/invoice-account.mjs";

const state = {
  customers: [{ id: "customer" }, { id: "other" }],
  sales: [
    {
      id: "older", customerId: "customer", total: 300, date: "2026-11-30", paid: 300,
      payments: [{ method: "account", paidAt: "2026-11-30", amount: 300 }],
      returnRecords: [{ date: "2026-12-02", amount: 300 }],
    },
    { id: "kept", customerId: "customer", total: 250, date: "2026-12-01" },
    { id: "other", customerId: "other", total: 900, date: "2026-12-01" },
  ],
  accountPayments: [{ id: "cash", customerId: "customer", amount: 300, paidAt: "2026-11-30" }],
};

test("a paid return credits the account once, including legacy account allocations", () => {
  const rows = buildCustomerDays(state).filter(([id]) => id === "customer");
  assert.deepEqual(rows.map(([, date, goods, payments]) => [date, goods, payments]), [
    ["2026-11-30", 30000, 30000],
    ["2026-12-01", 55000, 30000],
    ["2026-12-02", 25000, 30000],
  ]);
});

test("a closed returned invoice with no payment evidence does not create a cash entry", () => {
  const rows = buildCustomerDays({ ...state, accountPayments: [], sales: [
    { ...state.sales[0], paid: 0, payments: [], paymentStatus: "paid" }, state.sales[1],
  ] });
  assert.deepEqual(rows.at(-1).slice(2, 4), [25000, 0]);
});

test("a dated summary looks up only the opening and closing cumulative rows", async () => {
  const calls = [];
  const client = { query: async (sql, params) => {
    calls.push({ sql, params });
    return { rows: [calls.length === 1
      ? { goods_cents: 10000, paid_cents: 2000 }
      : { goods_cents: 35000, paid_cents: 32000 }] };
  } };
  const result = await readCustomerJournal(client, "customer", {
    from: "2026-12-01", to: "2026-12-31", details: false,
  });
  assert.equal(calls.length, 2);
  assert.ok(calls.every(({ sql }) => sql.includes("ORDER BY day DESC LIMIT 1")));
  assert.deepEqual(result, { opening: 80, goods: 250, payments: 300, balance: 30, activity: [] });
});

test("account payment settles oldest invoices and holds the remainder before the next one", () => {
  const sales = [
    { id: "newer", date: "2026-12-03", total: 100, paid: 0 },
    { id: "oldest", date: "2026-12-01", total: 300, paid: 0 },
    { id: "middle", date: "2026-12-02", total: 250, paid: 0 },
  ];
  assert.deepEqual(planAccountPayment(sales, 350, 100, "2026-12-04T12:00:00Z"), {
    allocations: [{ invoiceId: "oldest", amount: 300 }],
    allocatedAmount: 300,
    unusedCredit: 150,
  });
  assert.deepEqual(planAccountPayment(sales, 400, 0, "2026-12-01T12:00:00Z"), {
    allocations: [{ invoiceId: "oldest", amount: 300 }],
    allocatedAmount: 300,
    unusedCredit: 100,
  });
});

test("invoice details prefer the item snapshot and can recover size on older sales", () => {
  assert.deepEqual(invoiceItemFields({ name: "2006 · Brand · Blue · Size 42" }, { code: "changed", color: "Red" }), {
    code: "2006", color: "Blue", size: "42",
  });
});
