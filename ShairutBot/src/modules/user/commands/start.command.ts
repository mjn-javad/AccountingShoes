import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { userService } from "../services/user.service.js";
import { replyWithPortfolioScreen } from "../../portfolio/portfolio.renderer.js";
import { mainScreen } from "../../portfolio/portfolio.view.js";

export async function startCommand(ctx: CommandContext<AppContext>) {
  const user = ctx.from;

  if (!user) {
    return;
  }

  await userService.syncTelegramUser({
    id: user.id,
    username: user.username,
    firstName: user.first_name,
    lastName: user.last_name,
    languageCode: user.language_code,
  });

  await replyWithPortfolioScreen(ctx, mainScreen(ctx, user.first_name));
}
