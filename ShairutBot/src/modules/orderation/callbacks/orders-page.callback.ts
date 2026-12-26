import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { showOrdersPage } from "../views/orders.view.js";

export async function ordersPageCallback(
  ctx: CallbackQueryContext<AppContext>,
) {
  const data = ctx.callbackQuery.data;

  const [, , pageText] = data.split(":");

  if (!pageText) {
    await ctx.answerCallbackQuery({
      text: "شماره صفحه نامعتبر است.",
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

  await ctx.answerCallbackQuery();

  await showOrdersPage(ctx, page, {
    edit: true,
  });
}

export async function ordersNoopCallback(
  ctx: CallbackQueryContext<AppContext>,
) {
  await ctx.answerCallbackQuery({
    text: "این عدد، شماره صفحه فعلی است.",
  });
}
