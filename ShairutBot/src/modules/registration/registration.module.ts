import { Composer } from "grammy";

import type { AppContext } from "../../types/context.js";
import { getCustomerInvoices, getStoreCustomer } from "../../store/store.service.js";

export const registrationModule = new Composer<AppContext>();

registrationModule.command("register", async (ctx) => {
  await ctx.conversation.enter("registrationConversation");
});

const money = (value: number) => `${value.toLocaleString("en-US")} AED`;
const dateText = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(date);
};

function invoiceText(invoice: Awaited<ReturnType<typeof getCustomerInvoices>>[number]): string {
  const items = invoice.items.length
    ? invoice.items.map((item) => `👟 ${item.name || "Shoe"} × ${item.qty || 0} — ${money(Number(item.price || 0))}`).join("\n")
    : "👟 Invoice items are recorded in the store system.";
  const delivery = invoice.deliveredByDriver
    ? `🚚 Delivery: Handed to driver${invoice.driverDetails ? ` (${invoice.driverDetails})` : ""}`
    : "🤝 Delivery: Handed to customer";
  const returns = invoice.returnRecords.length
    ? `\n↩️ Returns:\n${invoice.returnRecords.map((item) => `• ${item.productName || "Item"} × ${item.qty || 0} — ${money(Number(item.amount || 0))} on ${dateText(item.date || "")}\n  ${item.returnedBy === "driver" ? `🚚 Driver: ${item.driverDetails || "details unavailable"}` : "🤝 Returned by customer"}`).join("\n")}`
    : "";
  const payments = invoice.payments.length
    ? `\n💳 Payments:\n${invoice.payments.map((item) => `• ${money(Number(item.amount || 0))} on ${dateText(item.paidAt || "")} (${item.method || "other"})`).join("\n")}`
    : "";
  return [
    `🧾 Invoice #${invoice.id}`,
    `📅 Created: ${dateText(invoice.createdAt)}`,
    items,
    `💰 Total: ${money(invoice.total)}`,
    `💳 Payment status: ${invoice.paymentStatus}`,
    `📌 Outstanding balance: ${money(Math.max(0, invoice.total - invoice.returnedTotal - invoice.paid))}`,
    delivery,
    returns,
    payments,
  ].filter(Boolean).join("\n");
}

async function showInvoices(ctx: AppContext) {
  if (!ctx.from) return;
  const customer = await getStoreCustomer(ctx.from.id);
  if (!customer) {
    await ctx.reply("📝 You are not registered yet. Choose Register and send your name first.");
    return;
  }
  if (customer.status !== "approved") {
    await ctx.reply(customer.status === "pending"
      ? "⏳ Your registration is waiting for store approval. You will be able to view invoices after approval."
      : "❌ Your registration is not approved. Please register again or contact the store.");
    return;
  }
  const invoices = await getCustomerInvoices(customer);
  if (!invoices.length) {
    await ctx.reply("🧾 No invoices were found for your account.");
    return;
  }
  const chunks: string[] = [];
  let chunk = "🧾 Your invoices:\n\n";
  for (const invoice of invoices) {
    const text = `${invoiceText(invoice)}\n\n`;
    if (chunk.length + text.length > 3800) {
      chunks.push(chunk);
      chunk = "";
    }
    chunk += text;
  }
  if (chunk) chunks.push(chunk);
  for (const part of chunks) await ctx.reply(part.trim());
}

export async function showCustomerStatus(ctx: AppContext) {
  if (!ctx.from) return;
  const customer = await getStoreCustomer(ctx.from.id);
  if (!customer) {
    await ctx.reply("📝 You are not registered. Choose Register to submit your name.");
    return;
  }
  const status = customer.status === "approved" ? "approved" : customer.status === "pending" ? "waiting for approval" : "rejected";
  const icon = customer.status === "approved" ? "✅" : customer.status === "pending" ? "⏳" : "❌";
  await ctx.reply(`${icon} Registration status: ${status}.\n👤 Name: ${customer.name}`);
}

registrationModule.command("invoices", showInvoices);
registrationModule.command("status", showCustomerStatus);
registrationModule.hears(/^(?:📝 )?Register$/, async (ctx) => ctx.conversation.enter("registrationConversation"));
registrationModule.hears(/^(?:🧾 )?My invoices$/, showInvoices);
registrationModule.hears(/^(?:👤 )?My status$/, showCustomerStatus);
