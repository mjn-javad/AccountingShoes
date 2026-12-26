import type { CommandContext } from "grammy";

import type { AppContext } from "../../../types/context.js";

import { showOrdersPage } from "../views/orders.view.js";

export async function ordersCommand(ctx: CommandContext<AppContext>) {
  await showOrdersPage(ctx, 1);
}
