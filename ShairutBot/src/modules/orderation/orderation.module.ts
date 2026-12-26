import { Composer } from "grammy";

import type { AppContext } from "../../types/context.js";

import {
  confirmOrderCancellationCallback,
  requestOrderCancellationCallback,
} from "./callbacks/order-cancel.callback.js";

import { orderDetailsCallback } from "./callbacks/order-details.callback.js";

import {
  ordersNoopCallback,
  ordersPageCallback,
} from "./callbacks/orders-page.callback.js";

import { ordersCommand } from "./commands/orders.command.js";
import { orderCommand } from "./commands/order.command..js";

export const orderationModule = new Composer<AppContext>();

orderationModule.command("order", orderCommand);

orderationModule.command("orders", ordersCommand);

orderationModule.callbackQuery(/^orders:page:\d+$/, ordersPageCallback);

orderationModule.callbackQuery("orders:noop", ordersNoopCallback);

orderationModule.callbackQuery(/^order:view:[^:]+:\d+$/, orderDetailsCallback);

orderationModule.callbackQuery(
  /^order:cancel:[^:]+:\d+$/,
  requestOrderCancellationCallback,
);

orderationModule.callbackQuery(
  /^order:cancel-confirm:[^:]+:\d+$/,
  confirmOrderCancellationCallback,
);
