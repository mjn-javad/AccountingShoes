import { InlineKeyboard } from "grammy";

import type { AppContext } from "../../../types/context.js";

type TranslationContext = Pick<AppContext, "t">;

export function createMainKeyboard(ctx: TranslationContext) {
  return new InlineKeyboard()
    .text(ctx.t("button-profile"), "menu:profile")
    .text(ctx.t("button-orders"), "menu:orders")
    .row()
    .text(ctx.t("button-settings"), "menu:settings")
    .text(ctx.t("button-support"), "menu:support");
}
