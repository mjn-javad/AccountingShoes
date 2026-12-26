import type { AppConversation, AppConversationContext } from "../types/context.js";
import { getStoreCustomer, registerStoreCustomer } from "../store/store.service.js";

export async function registrationConversation(conversation: AppConversation, ctx: AppConversationContext) {
  if (!ctx.from) return;
  const telegramId = ctx.from.id;
  const existing = await conversation.external(() => getStoreCustomer(telegramId));
  if (existing?.status === "approved") {
    await ctx.reply("✅ Your account is already approved. Use My invoices to view your invoices.");
    return;
  }
  if (existing?.status === "pending") {
    await ctx.reply("⏳ Your registration is already waiting for store approval.");
    return;
  }

  await ctx.reply("📝 Registration started. Please send your full name.\n\nSend /cancel to stop.");
  let name = "";
  while (!name) {
    const response = await conversation.waitFor("message:text");
    const input = response.msg.text.trim();
    if (/^\/?cancel$/i.test(input)) {
      await response.reply("❌ Registration cancelled.");
      return;
    }
    if (input.length < 2 || input.length > 255 || input.startsWith("/")) {
      await response.reply("⚠️ Please send a valid name between 2 and 255 characters, or send /cancel.");
      continue;
    }
    name = input;
  }
  await conversation.external(() => registerStoreCustomer(telegramId, name));
  await ctx.reply("✅ Your name and Telegram ID were submitted.\n\n⏳ The store owner must approve your account before invoices can be shown.");
}
