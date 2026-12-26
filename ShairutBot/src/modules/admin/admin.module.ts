import { Composer } from "grammy";

import type { AppContext } from "../../types/context.js";

import { adminHomeCallback } from "./callbacks/admin-home.callback.js";

import { adminOrderDetailsCallback } from "./callbacks/admin-order-details.callback.js";

import { adminOrderStatusCallback } from "./callbacks/admin-order-status.callback.js";

import {
  adminNoopCallback,
  adminOrdersCallback,
} from "./callbacks/admin-orders.callback.js";

import { adminStatsCallback } from "./callbacks/admin-stats.callback.js";

import { adminCommand } from "./commands/admin.command.js";

import { statsCommand } from "./commands/stats.command.js";

import { adminAuthMiddleware } from "./middlewares/admin-auth.middleware.js";

export const adminModule = new Composer<AppContext>();

adminModule.command("admin", adminAuthMiddleware, adminCommand);

adminModule.command("stats", adminAuthMiddleware, statsCommand);

adminModule.callbackQuery("admin:home", adminAuthMiddleware, adminHomeCallback);

adminModule.callbackQuery(
  "admin:stats",
  adminAuthMiddleware,
  adminStatsCallback,
);

adminModule.callbackQuery(
  /^admin:orders:page:\d+$/,
  adminAuthMiddleware,
  adminOrdersCallback,
);

adminModule.callbackQuery("admin:noop", adminAuthMiddleware, adminNoopCallback);

adminModule.callbackQuery(
  /^admin:order:[^:]+:\d+$/,
  adminAuthMiddleware,
  adminOrderDetailsCallback,
);

adminModule.callbackQuery(
  /^admin:order-status:[^:]+:[A-Z_]+:\d+$/,
  adminAuthMiddleware,
  adminOrderStatusCallback,
);
