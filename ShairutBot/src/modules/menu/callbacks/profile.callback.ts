import type { CallbackQueryContext, Context } from "grammy";

import { createProfileKeyboard } from "../keyboards/profile.keyboard.js";

export async function profileCallback(ctx: CallbackQueryContext<Context>) {
  await ctx.answerCallbackQuery();

  const user = ctx.from;

  await ctx.editMessageText(
    `👤 Profile

    ID: ${user.id}
    Name: ${user.first_name}
    Username: ${user.username ? `@${user.username}` : "ندارد"}`,
    {
      reply_markup: createProfileKeyboard(),
    },
  );
}
