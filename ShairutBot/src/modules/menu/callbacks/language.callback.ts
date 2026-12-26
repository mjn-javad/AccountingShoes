import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { createLanguageKeyboard } from "../keyboards/language.keyboard.js";

export async function languageCallback(ctx: CallbackQueryContext<AppContext>) {
  await ctx.answerCallbackQuery();

  await ctx.editMessageText(ctx.t("language-title"), {
    reply_markup: createLanguageKeyboard(ctx),
  });
}
