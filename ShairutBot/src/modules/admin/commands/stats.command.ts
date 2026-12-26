import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { showAdminStats } from "../views/admin.view.js";

export async function statsCommand(ctx: CommandContext<AppContext>) {
  await showAdminStats(ctx);
}
