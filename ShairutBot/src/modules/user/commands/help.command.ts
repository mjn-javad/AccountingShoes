import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

export async function helpCommand(ctx: CommandContext<AppContext>) {
  await ctx.reply(ctx.t("pf-help"), { parse_mode: "HTML" });
}
