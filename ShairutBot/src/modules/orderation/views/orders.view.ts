import type { AppContext } from "../../../types/context.js";

import { createOrdersKeyboard } from "../keyboards/orderation.keyboard.js";

import { orderationService } from "../services/orderation.service.js";

interface ShowOrdersPageOptions {
  edit?: boolean;
}

export async function showOrdersPage(
  ctx: AppContext,
  requestedPage: number,
  options: ShowOrdersPageOptions = {},
) {
  const user = ctx.from;

  if (!user) {
    return;
  }

  const result = await orderationService.getUserOrdersPage(
    user.id,
    requestedPage,
  );

  if (result.total === 0) {
    const text = `📭 هنوز سفارشی ثبت نکرده‌ای.

برای ثبت سفارش از دستور /order استفاده کن.`;

    if (options.edit) {
      await ctx.editMessageText(text);
    } else {
      await ctx.reply(text);
    }

    return;
  }

  const text = `📦 سفارش‌های شما

تعداد کل: ${result.total}
صفحه ${result.page} از ${result.totalPages}

برای مشاهده جزئیات، یک سفارش را انتخاب کن:`;

  const keyboard = createOrdersKeyboard({
    orders: result.orders,
    page: result.page,
    totalPages: result.totalPages,
  });

  if (options.edit) {
    await ctx.editMessageText(text, {
      reply_markup: keyboard,
    });
  } else {
    await ctx.reply(text, {
      reply_markup: keyboard,
    });
  }
}
