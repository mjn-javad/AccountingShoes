import { InlineKeyboard } from "grammy";

import type { AppContext } from "../../../types/context.js";

type TranslationContext = Pick<AppContext, "t">;

export function createSettingsKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("button-language"), "settings:language")
    .row()
    .text(ctx.t("button-notifications"), "settings:notifications")
    .row()
    .text(ctx.t("button-back"), "menu:main");
}
