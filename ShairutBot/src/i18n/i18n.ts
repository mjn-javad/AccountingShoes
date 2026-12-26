import { fileURLToPath } from "node:url";

import { I18n } from "@grammyjs/i18n";

import type { AppContext } from "../types/context.js";

import { userService } from "../modules/user/services/user.service.js";

import { DEFAULT_LOCALE, normalizeLocale } from "./supported-locales.js";

const localesDirectory = fileURLToPath(new URL("./locales", import.meta.url));

export const i18n = new I18n<AppContext>({
  defaultLocale: DEFAULT_LOCALE,

  directory: localesDirectory,

  localeNegotiator: async (ctx) => {
    const telegramUser = ctx.from;

    if (!telegramUser) {
      return DEFAULT_LOCALE;
    }

    const databaseUser = await userService.findByTelegramId(telegramUser.id);

    // New visitors always start in English and may explicitly switch language.
    return normalizeLocale(databaseUser?.locale ?? DEFAULT_LOCALE);
  },

  fluentBundleOptions: {
    useIsolating: false,
  },
});
