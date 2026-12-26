import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { AdminError } from "../errors/admin.error.js";

import { adminService } from "../services/admin.service.js";

import { showAdminOrderDetails } from "../views/admin.view.js";

export async function adminOrderStatusCallback(
  ctx: CallbackQueryContext<AppContext>,
) {
  const data = ctx.callbackQuery.data;

  const [, , orderId, requestedStatus, pageText] = data.split(":");

  if (!orderId || !requestedStatus || !pageText) {
    await ctx.answerCallbackQuery({
      text: "اطلاعات تغییر وضعیت نامعتبر است.",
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
    await adminService.changeOrderStatus(orderId, requestedStatus);

    await ctx.answerCallbackQuery({
      text: "وضعیت سفارش تغییر کرد.",
    });

    await showAdminOrderDetails(ctx, orderId, page);
  } catch (error) {
    if (error instanceof AdminError) {
      await ctx.answerCallbackQuery({
        text: error.userMessage,
        show_alert: true,
      });

      return;
    }

    throw error;
  }
}
