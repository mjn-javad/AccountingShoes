import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { showAdminPanel } from "../views/admin.view.js";

export async function adminCommand(ctx: CommandContext<AppContext>) {
  await showAdminPanel(ctx);
}
