import assert from "node:assert/strict";
import test from "node:test";

import { normalizeInvoice, parsePayload } from "./store.service.js";

test("store payloads are parsed safely", () => {
  assert.deepEqual(parsePayload('{"name":"Customer"}'), { name: "Customer" });
  assert.deepEqual(parsePayload("invalid json"), {});
  assert.deepEqual(parsePayload(null), {});
});

test("invoice status and return total are calculated from stored events", () => {
  const invoice = normalizeInvoice({
    id: "invoice-1",
    sale_date: "2026-12-26T10:00:00.000Z",
    customer_name: "Customer",
    total: "1000.00",
    status: "partial",
    payload: {
      id: "invoice-1",
      total: 1000,
      paid: 300,
      items: [{ name: "Black shoe", qty: 1, price: 1000 }],
      payments: [{ amount: 300, paidAt: "2026-12-26T11:00:00.000Z" }],
      returnRecords: [{ productName: "Black shoe", qty: 0.2, amount: 200, date: "2026-12-27T09:00:00.000Z" }],
    },
  });

  assert.equal(invoice.paymentStatus, "partial");
  assert.equal(invoice.returnedTotal, 200);
  assert.equal(invoice.total - invoice.returnedTotal - invoice.paid, 500);
  assert.equal(invoice.items[0]?.name, "Black shoe");
});

test("a fully paid invoice is reported as paid", () => {
  const invoice = normalizeInvoice({
    id: "invoice-2",
    sale_date: "2026-12-26",
    customer_name: "Customer",
    total: 500,
    status: "final",
    payload: { total: 500, paid: 500 },
  });

  assert.equal(invoice.paymentStatus, "paid");
});
