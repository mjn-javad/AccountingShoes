import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { createSettingsKeyboard } from "../keyboards/settings.keyboard.js";

export async function settingsCallback(ctx: CallbackQueryContext<AppContext>) {
  await ctx.answerCallbackQuery();

  await ctx.editMessageText(ctx.t("settings-title"), {
    reply_markup: createSettingsKeyboard(ctx),
  });
}
