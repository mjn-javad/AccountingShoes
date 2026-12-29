import { randomUUID } from "node:crypto";
import { loadState, saveState } from "./database.mjs";

const finitePositive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
const finiteNonNegative = (value) => Number.isFinite(Number(value)) && Number(value) >= 0;
const money = (value) => `${Number(value || 0).toLocaleString("en-US")} AED`;
const dateText = (value) => new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

export async function createInvoiceFromAiDraft(input, userId) {
  if (!input || input.status !== "ready" || !input.customer?.id || !Array.isArray(input.items) || !input.items.length) throw Object.assign(new Error("The AI draft is not ready to register."), { code: "AI_DRAFT_NOT_READY", statusCode: 400 });
  if (input.deliveredByDriver && !String(input.driverDetails || "").trim()) throw Object.assign(new Error("Driver details are required."), { code: "DRIVER_DETAILS_REQUIRED", statusCode: 400 });
  const commandId = String(input.commandId || randomUUID());

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const state = await loadState();
    const existing = state.sales.find((sale) => sale.aiCommandId === commandId);
    if (existing) return { sale: existing, revision: state.databaseMeta.revision, duplicate: true };
    const customer = state.customers.find((item) => String(item.id) === String(input.customer.id));
    if (!customer) throw Object.assign(new Error("The selected customer no longer exists."), { code: "CUSTOMER_NOT_FOUND", statusCode: 404 });
    const items = input.items.map((draftItem) => {
      const product = state.products.find((item) => String(item.id) === String(draftItem.productId));
      if (!product) throw Object.assign(new Error(`Shoe ${draftItem.code || draftItem.productId} no longer exists.`), { code: "PRODUCT_NOT_FOUND", statusCode: 404 });
      if (!String(draftItem.size || "").trim()) throw Object.assign(new Error("Shoe size is required."), { code: "SIZE_REQUIRED", statusCode: 400 });
      if (!finitePositive(draftItem.quantity) || !finiteNonNegative(draftItem.unitPrice)) throw Object.assign(new Error("Invoice quantity or price is invalid."), { code: "INVALID_AI_DRAFT", statusCode: 400 });
      if (String(product.code || "").trim().toLowerCase() !== String(draftItem.code || "").trim().toLowerCase() || String(product.color || "").trim().toLowerCase() !== String(draftItem.color || "").trim().toLowerCase()) throw Object.assign(new Error("The selected shoe code or color changed. Analyze the command again."), { code: "PRODUCT_MISMATCH", statusCode: 409 });
      return { id: randomUUID(), productId: String(product.id), name: `${product.code} · ${product.brand} · ${product.color} · Size ${String(draftItem.size).trim()}`, size: String(draftItem.size).trim(), qty: Number(draftItem.quantity), price: Number(draftItem.unitPrice) };
    });
    const total = items.reduce((sum, item) => sum + item.qty * item.price, 0);
    const createdAt = new Date().toISOString();
    const paidInFull = Boolean(input.paidInFull);
    const sale = {
      id: randomUUID(), aiCommandId: commandId, date: createdAt.slice(0, 10), createdAt,
      customerId: String(customer.id), customerName: customer.name, telegramId: customer.telegramId, items, total,
      paid: paidInFull ? total : 0, paymentStatus: paidInFull ? "paid" : "unpaid",
      lost: Boolean(input.finalNegotiatedPrice), deliveredByDriver: Boolean(input.deliveredByDriver),
      driverDetails: String(input.driverDetails || "").trim(),
      payments: paidInFull ? [{ id: randomUUID(), amount: total, method: "cash", paidAt: createdAt }] : [], returnRecords: [],
    };
    const itemText = items.map((item) => `👟 ${item.name} × ${item.qty} — ${money(item.price)}`).join("\n");
    const notification = customer.telegramId ? {
      id: randomUUID(), telegramId: customer.telegramId, channel: "telegram", delivered: false, sentAt: createdAt,
      message: `🧾 NEW INVOICE\n\n📅 ${dateText(createdAt)}\n${itemText}\n\n💰 Total: ${money(total)}\n${paidInFull ? "✅ Payment: Paid in full" : "⏳ Payment: Unpaid"}${sale.deliveredByDriver ? `\n🚚 Delivered by driver: ${sale.driverDetails}` : "\n🤝 Delivered to you"}`,
    } : null;
    const next = {
      ...state, sales: [sale, ...state.sales],
      customers: state.customers.map((item) => String(item.id) === String(customer.id) ? { ...item, debt: Math.max(0, Number(item.debt || 0) + total - sale.paid), totalBuy: Number(item.totalBuy || 0) + total } : item),
      notifications: notification ? [notification, ...state.notifications] : state.notifications,
    };
    delete next.databaseMeta;
    try {
      const saved = await saveState(next, userId, state.databaseMeta.revision);
      return { sale, revision: saved.revision, duplicate: false };
    } catch (error) {
      if (error.code === "STATE_CONFLICT" && attempt === 0) continue;
      throw error;
    }
  }
  throw Object.assign(new Error("The store data changed while registering the invoice. Try again."), { code: "STATE_CONFLICT", statusCode: 409 });
}
