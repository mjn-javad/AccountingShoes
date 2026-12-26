import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { replyWithPortfolioScreen } from "../../portfolio/portfolio.renderer.js";
import { mainScreen } from "../../portfolio/portfolio.view.js";

export async function menuCommand(ctx: CommandContext<AppContext>) {
  await replyWithPortfolioScreen(ctx, mainScreen(ctx, ctx.from?.first_name));
}
