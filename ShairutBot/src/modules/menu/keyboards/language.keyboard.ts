import { InlineKeyboard } from "grammy";

import type { AppContext } from "../../../types/context.js";

type TranslationContext = Pick<AppContext, "t">;

export function createLanguageKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text("🇮🇷 فارسی", "language:fa")
    .row()
    .text("🇬🇧 English", "language:en")
    .row()
    .text("🇸🇦 العربية", "language:ar")
    .row()
    .text(ctx.t("button-back"), "menu:settings");
}
