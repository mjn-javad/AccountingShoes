import { invoiceItemFields } from "../lib/invoice-account.mjs";

const cents = (value) => Math.round((Number(value) || 0) * 100);
const dayOf = (value) => {
  const date = new Date(value || "");
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "";
};

// Derived from the existing documents. Internal allocations and credit use
// settle invoices but never represent money received from the customer.
export function buildCustomerDays(state) {
  const byCustomer = new Map(state.customers.map((customer) => [String(customer.id), new Map()]));
  const chatOwners = new Map(state.customers.filter((customer) => customer.telegramId)
    .map((customer) => [String(customer.telegramId), String(customer.id)]));
  const products = new Map((state.products || []).map((product) => [String(product.id), product]));
  const add = (id, date, event) => {
    const days = byCustomer.get(String(id));
    const day = dayOf(date);
    if (!days || !day) return;
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(event);
  };
  for (const sale of state.sales) {
    const id = sale.customerId || chatOwners.get(String(sale.telegramId));
    const soldAt = sale.createdAt || sale.date;
    add(id, soldAt, {
      kind: "sale", amount: cents(sale.total), id: sale.id,
      items: (sale.items || []).map((item) => ({
        ...invoiceItemFields(item, products.get(String(item.productId))), qty: item.qty, price: item.price,
      })),
    });
    let returned = 0;
    for (const entry of sale.returnRecords || []) {
      const amount = cents(entry.amount);
      returned += amount;
      add(id, entry.date || entry.returnedAt || soldAt, {
        kind: "return", amount, id: sale.id,
        item: invoiceItemFields((sale.items || []).find((item) => entry.saleItemId
          ? item.id === entry.saleItemId : item.productId === entry.productId) || { name: entry.productName },
        products.get(String(entry.productId))),
        qty: entry.qty,
      });
    }
    // Historical aggregates sometimes predate per-item return events.
    if (cents(sale.returnedTotal) > returned) add(id, soldAt, {
      kind: "return", amount: cents(sale.returnedTotal) - returned, id: sale.id,
      description: "Historical return (date unavailable)",
    });
    const payments = sale.payments?.length ? sale.payments : Number(sale.paid) > 0
      ? [{ amount: sale.paid, paidAt: soldAt, method: sale.paymentMethod }]
      : [];
    for (const payment of payments) {
      if (!["account", "credit"].includes(payment.method) && cents(payment.amount) > 0) {
        add(id, payment.paidAt || soldAt, { kind: "payment", amount: cents(payment.amount), id: sale.id });
      }
    }
  }
  for (const payment of state.accountPayments || []) {
    add(payment.customerId, payment.paidAt, { kind: "payment", amount: cents(payment.amount), id: payment.id });
  }
  const rows = [];
  for (const [id, days] of byCustomer) {
    let goods = 0;
    let paid = 0;
    for (const [day, events] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
      for (const event of events) {
        if (event.kind === "payment") paid += event.amount;
        else goods += event.kind === "return" ? -event.amount : event.amount;
      }
      rows.push([id, day, goods, paid, JSON.stringify(events)]);
    }
  }
  return rows;
}

export async function rebuildCustomerJournal(client, state) {
  const rows = buildCustomerDays(state);
  await client.query("DELETE FROM customer_statement_days");
  for (let offset = 0; offset < rows.length; offset += 100) {
    const batch = rows.slice(offset, offset + 100);
    await client.query(
      `INSERT INTO customer_statement_days(customer_id,day,goods_cents,paid_cents,events)
       VALUES ${batch.map(() => "(?,?,?,?,?)").join(",")}`, batch.flat(),
    );
  }
}

export async function readCustomerJournal(client, id, { from, to, details }) {
  const prior = async (operator, boundary) => {
    const result = await client.query(
      `SELECT goods_cents,paid_cents FROM customer_statement_days
       WHERE customer_id=? ${boundary ? `AND day ${operator} ?` : ""}
       ORDER BY day DESC LIMIT 1`, boundary ? [id, boundary] : [id],
    );
    return result.rows[0] || { goods_cents: 0, paid_cents: 0 };
  };
  const start = from ? await prior("<", from) : { goods_cents: 0, paid_cents: 0 };
  const end = await prior("<=", to);
  const opening = (Number(start.goods_cents) - Number(start.paid_cents)) / 100;
  const goods = (Number(end.goods_cents) - Number(start.goods_cents)) / 100;
  const payments = (Number(end.paid_cents) - Number(start.paid_cents)) / 100;
  const activity = details ? (await client.query(
    `SELECT DATE_FORMAT(day,'%Y-%m-%d') AS day,events FROM customer_statement_days
     WHERE customer_id=? ${from ? "AND day>=?" : ""} ${to ? "AND day<=?" : ""} ORDER BY day`,
    [id, ...[from, to].filter(Boolean)],
  )).rows.flatMap(({ day, events }) =>
    (typeof events === "string" ? JSON.parse(events) : events).map((event) => ({ day, ...event }))) : [];
  return { opening, goods, payments, balance: (Number(end.goods_cents) - Number(end.paid_cents)) / 100, activity };
}
