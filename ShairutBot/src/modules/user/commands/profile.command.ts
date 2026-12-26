import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { normalizeLocale } from "../../../i18n/supported-locales.js";

import { userService } from "../services/user.service.js";

export async function profileCommand(ctx: CommandContext<AppContext>) {
  const telegramUser = ctx.from;

  if (!telegramUser) {
    return;
  }

  const user = await userService.findByTelegramId(telegramUser.id);

  if (!user) {
    await ctx.reply(ctx.t("profile-not-found"));

    return;
  }

  const username = user.username ? `@${user.username}` : ctx.t("value-not-set");

  const locale = normalizeLocale(user.locale ?? user.languageCode);

  const language = ctx.t(`locale-${locale}`);

  await ctx.reply(
    ctx.t("profile-message", {
      id: user.telegramId.toString(),
      name: user.firstName,
      username,
      language,
    }),
  );
}
