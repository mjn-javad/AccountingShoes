import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { editPortfolioScreen } from "../../portfolio/portfolio.renderer.js";
import { mainScreen } from "../../portfolio/portfolio.view.js";

export async function mainCallback(ctx: CallbackQueryContext<AppContext>) {
  await ctx.answerCallbackQuery();

  await editPortfolioScreen(ctx, mainScreen(ctx, ctx.from.first_name));
}
