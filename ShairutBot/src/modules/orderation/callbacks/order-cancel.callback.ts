import type { CallbackQueryContext } from "grammy";

import { OrderStatus } from "../../../generated/prisma/enums.js";

import type { AppContext } from "../../../types/context.js";

import {
  createBackToOrdersKeyboard,
  createCancelOrderKeyboard,
} from "../keyboards/orderation.keyboard.js";

import { orderationService } from "../services/orderation.service.js";
import { OrderationError } from "../errors/orderation.errors.js";

export async function requestOrderCancellationCallback(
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

    if (order.status !== OrderStatus.PENDING) {
      await ctx.answerCallbackQuery({
        text: "این سفارش دیگر قابل لغو نیست.",
        show_alert: true,
      });
      return;
    }

    await ctx.answerCallbackQuery();
    await ctx.editMessageText(
      `⚠️ آیا از لغو این سفارش مطمئن هستی؟

        📦 محصول: ${order.title}
        🔢 تعداد: ${order.quantity}`,
      {
        reply_markup: createCancelOrderKeyboard({
          orderId,
          page,
        }),
      },
    );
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

export async function confirmOrderCancellationCallback(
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
    await orderationService.cancelOrder(orderId, ctx.from.id);

    await ctx.answerCallbackQuery({
      text: "سفارش با موفقیت لغو شد.",
    });

    await ctx.editMessageText(
      `✅ سفارش با موفقیت لغو شد.

می‌توانی به فهرست سفارش‌ها برگردی.`,
      {
        reply_markup: createBackToOrdersKeyboard(page),
      },
    );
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
