import { GrammyError, type CallbackQueryContext } from "grammy";

import type { AppContext } from "../../types/context.js";

import type { PortfolioScreen } from "./portfolio.view.js";

export async function editPortfolioScreen(
  ctx: CallbackQueryContext<AppContext>,
  screen: PortfolioScreen,
) {
  try {
    await ctx.editMessageText(screen.text, {
      parse_mode: "HTML",
      reply_markup: screen.keyboard,
    });
  } catch (error) {
    if (
      error instanceof GrammyError &&
      error.error_code === 400 &&
      error.description.includes("message is not modified")
    ) {
      return;
    }

    throw error;
  }
}

export async function replyWithPortfolioScreen(
  ctx: AppContext,
  screen: PortfolioScreen,
) {
  await ctx.reply(screen.text, {
    parse_mode: "HTML",
    reply_markup: screen.keyboard,
  });
}
