import type { MiddlewareFn } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { adminService } from "../services/admin.service.js";

export const adminAuthMiddleware: MiddlewareFn<AppContext> = async (
  ctx,
  next,
) => {
  const telegramId = ctx.from?.id;

  if (!telegramId) {
    return;
  }

  const isAdmin = await adminService.isAdmin(telegramId);

  if (!isAdmin) {
    if (ctx.callbackQuery) {
      await ctx.answerCallbackQuery({
        text: "⛔ دسترسی به این بخش مجاز نیست.",
        show_alert: true,
      });
    } else {
      await ctx.reply("⛔ دسترسی به این بخش مجاز نیست.");
    }

    return;
  }

  await next();
};
