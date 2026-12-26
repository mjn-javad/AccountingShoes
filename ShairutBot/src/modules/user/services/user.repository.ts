import { prisma } from "../../../lib/prisma.js";

import type { SupportedLocale } from "../../../i18n/supported-locales.js";

interface UpsertUserInput {
  telegramId: string;
  username: string | null;
  firstName: string;
  lastName: string | null;
  languageCode: string | null;
}

export const userRepository = {
  findByTelegramId(telegramId: string) {
    return prisma.user.findUnique({
      where: {
        telegramId: BigInt(telegramId),
      },
    });
  },

  upsert(input: UpsertUserInput) {
    return prisma.user.upsert({
      where: {
        telegramId: BigInt(input.telegramId),
      },

      update: {
        username: input.username,
        firstName: input.firstName,
        lastName: input.lastName,
        languageCode: input.languageCode,
      },

      create: {
        telegramId: BigInt(input.telegramId),
        username: input.username,
        firstName: input.firstName,
        lastName: input.lastName,
        languageCode: input.languageCode,
      },
    });
  },

  updateLocale(telegramId: string, locale: SupportedLocale) {
    return prisma.user.update({
      where: {
        telegramId: BigInt(telegramId),
      },

      data: {
        locale,
      },
    });
  },
};
