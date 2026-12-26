import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { showAdminPanel } from "../views/admin.view.js";

export async function adminHomeCallback(ctx: CallbackQueryContext<AppContext>) {
  await ctx.answerCallbackQuery();

  await showAdminPanel(ctx, true);
}
