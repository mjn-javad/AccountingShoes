import { InlineKeyboard } from "grammy";

import type { AppContext } from "../../../types/context.js";

type TranslationContext = Pick<AppContext, "t">;

export function createSelectLanguageKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("button-back"), "menu:settings")
    .row()
    .text(ctx.t("button-main-menu"), "menu:main");
}
