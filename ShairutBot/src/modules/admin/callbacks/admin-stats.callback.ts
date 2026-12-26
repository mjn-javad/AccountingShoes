import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { showAdminStats } from "../views/admin.view.js";

export async function adminStatsCallback(
  ctx: CallbackQueryContext<AppContext>,
) {
  await ctx.answerCallbackQuery();

  await showAdminStats(ctx, true);
}
