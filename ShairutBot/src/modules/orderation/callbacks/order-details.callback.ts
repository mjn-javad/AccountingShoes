import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { createOrderDetailsKeyboard } from "../keyboards/orderation.keyboard.js";

import { orderationService } from "../services/orderation.service.js";

import { formatOrderStatus } from "../utils/format-order-status.js";
import { OrderationError } from "../errors/orderation.errors.js";

export async function orderDetailsCallback(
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
    const order = await orderationService.getUserOrder(orderId, ctx.from.id);

    await ctx.answerCallbackQuery();

    const createdAt = order.createdAt.toLocaleString("fa-IR", {
      timeZone: "Asia/Tehran",
    });

    const text = `📦 جزئیات سفارش

نام محصول: ${order.title}
تعداد: ${order.quantity}
وضعیت: ${formatOrderStatus(order.status)}
شناسه سفارش: ${order.id}
تاریخ ثبت: ${createdAt}`;

    await ctx.editMessageText(text, {
      reply_markup: createOrderDetailsKeyboard({
        orderId: order.id,
        page,
        canCancel: order.status === "PENDING",
      }),
    });
  } catch (error) {
    if (error instanceof OrderationError) {
      await ctx.answerCallbackQuery({
        text: error.userMessage,
        show_alert: true,
      });

      return;
    }

    throw error;
  }
}
