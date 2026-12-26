import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

export async function orderCommand(ctx: CommandContext<AppContext>) {
  await ctx.conversation.enter("orderationConversation");
}
