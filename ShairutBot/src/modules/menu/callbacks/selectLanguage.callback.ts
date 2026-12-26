import type { CallbackQueryContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import {
  isSupportedLocale,
  type SupportedLocale,
} from "../../../i18n/supported-locales.js";

import { userService } from "../../user/services/user.service.js";

import { createSelectLanguageKeyboard } from "../keyboards/selectLanguage.keyboard.js";

export async function selectLanguage(ctx: CallbackQueryContext<AppContext>) {
  const data = ctx.callbackQuery.data;

  const [, localeText] = data.split(":");

  if (!localeText || !isSupportedLocale(localeText)) {
    await ctx.answerCallbackQuery({
      text: "Invalid language",
      show_alert: true,
    });

    return;
  }

  const locale: SupportedLocale = localeText;

  const telegramUser = ctx.from;

  await userService.syncTelegramUser({
    id: telegramUser.id,
    username: telegramUser.username,
    firstName: telegramUser.first_name,
    lastName: telegramUser.last_name,
    languageCode: telegramUser.language_code,
  });

  await userService.setLocale(telegramUser.id, locale);

  // زبان Update جاری را فوراً تغییر می‌دهد.
  ctx.i18n.useLocale(locale);

  await ctx.answerCallbackQuery({
    text: ctx.t("language-changed"),
  });

  await ctx.editMessageText(ctx.t("language-changed"), {
    reply_markup: createSelectLanguageKeyboard(ctx),
  });
}
