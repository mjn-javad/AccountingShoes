import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { AdminError } from "../errors/admin.error.js";

import { showAdminOrderDetails } from "../views/admin.view.js";

export async function adminOrderDetailsCallback(
  ctx: CallbackQueryContext<AppContext>,
) {
  const data = ctx.callbackQuery.data;

  const [, , orderId, pageText] = data.split(":");

  if (!orderId || !pageText) {
    await ctx.answerCallbackQuery({
      text: "اطلاعات سفارش نامعتبر است.",
      show_alert: true,
    });

    return;
  }

  const page = Number(pageText);

  if (!Number.isInteger(page) || page < 1) {
    await ctx.answerCallbackQuery({
      text: "شماره صفحه نامعتبر است.",
      show_alert: true,
    });

    return;
  }

  try {
    await ctx.answerCallbackQuery();

    await showAdminOrderDetails(ctx, orderId, page);
  } catch (error) {
    if (error instanceof AdminError) {
      await ctx.editMessageText(`❌ ${error.userMessage}`);

      return;
    }

    throw error;
  }
}
