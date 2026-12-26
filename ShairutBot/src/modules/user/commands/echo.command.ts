import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

export async function echoCommand(ctx: CommandContext<AppContext>) {
  const text = ctx.match.trim();

  if (!text) {
    await ctx.reply(ctx.t("echo-empty"));

    return;
  }

  await ctx.reply(text);
}
