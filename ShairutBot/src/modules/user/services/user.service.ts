import type { SupportedLocale } from "../../../i18n/supported-locales.js";

import { userRepository } from "./user.repository.js";

interface TelegramUserInput {
  id: number;
  username: string | undefined;
  firstName: string;
  lastName: string | undefined;
  languageCode: string | undefined;
}

export const userService = {
  syncTelegramUser(user: TelegramUserInput) {
    return userRepository.upsert({
      telegramId: String(user.id),

      username: user.username ?? null,

      firstName: user.firstName,

      lastName: user.lastName ?? null,

      languageCode: user.languageCode ?? null,
    });
  },

  findByTelegramId(telegramId: number) {
    return userRepository.findByTelegramId(String(telegramId));
  },

  setLocale(telegramId: number, locale: SupportedLocale) {
    return userRepository.updateLocale(String(telegramId), locale);
  },
};
