import type {
  AppConversation,
  AppConversationContext,
} from "../../../types/context.js";
import { OrderationError } from "../errors/orderation.errors.js";

import { orderationService } from "../services/orderation.service.js";

export async function orderationConversation(
  conversation: AppConversation,
  ctx: AppConversationContext,
) {
  const telegramId = ctx.from?.id;

  if (!telegramId) {
    await ctx.reply("❌ اطلاعات کاربر پیدا نشد.");

    return;
  }

  conversation.waitForCommand("cancel").then(async (cancelCtx) => {
    await cancelCtx.reply("❌ ثبت سفارش لغو شد.");

    await conversation.halt();
  });

  await ctx.reply(
    `📝 ثبت سفارش شروع شد.

در هر مرحله می‌توانی از دستور زیر استفاده کنی:
/cancel

نام محصول را وارد کن:`,
  );

  let title: string;

  while (true) {
    const value = (await conversation.form.text()).trim();

    if (value.length >= 2 && value.length <= 100) {
      title = value;
      break;
    }

    await ctx.reply(
      "❌ نام محصول باید بین ۲ تا ۱۰۰ کاراکتر باشد.\nدوباره وارد کن:",
    );
  }

  await ctx.reply("تعداد محصول را وارد کن:");

  let quantity: number;

  while (true) {
    const value = await conversation.form.int({
      otherwise: (invalidCtx) =>
        invalidCtx.reply("❌ لطفاً فقط یک عدد صحیح وارد کن."),
    });

    if (value >= 1 && value <= 100) {
      quantity = value;
      break;
    }

    await ctx.reply("❌ تعداد باید بین ۱ تا ۱۰۰ باشد.");
  }

  try {
    const orderId = await conversation.external(async () => {
      const order = await orderationService.createOrder({
        telegramId,
        title,
        quantity,
      });

      return order.id;
    });

    await ctx.reply(
      `✅ سفارش با موفقیت ثبت شد.

📦 محصول: ${title}
🔢 تعداد: ${quantity}
🆔 شناسه سفارش: ${orderId}

برای مشاهده سفارش‌ها:
/orders`,
    );
  } catch (error) {
    if (error instanceof OrderationError) {
      await ctx.reply(error.userMessage);
      return;
    }

    throw error;
  }
}
