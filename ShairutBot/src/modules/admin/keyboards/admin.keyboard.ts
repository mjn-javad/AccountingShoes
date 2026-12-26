import { InlineKeyboard } from "grammy";

import type { OrderStatus } from "../../../generated/prisma/enums.js";

import {
  formatOrderStatus,
  formatOrderStatusButton,
} from "../utils/format-order-status.js";

interface AdminOrderButton {
  id: string;
  title: string;
  status: OrderStatus;
}

interface CreateAdminOrdersKeyboardInput {
  orders: AdminOrderButton[];
  page: number;
  totalPages: number;
}

interface CreateAdminOrderDetailsKeyboardInput {
  orderId: string;
  page: number;
  allowedStatuses: OrderStatus[];
}

export function createAdminPanelKeyboard() {
  return new InlineKeyboard()
    .text("📊 آمار", "admin:stats")
    .row()
    .text("📦 مدیریت سفارش‌ها", "admin:orders:page:1");
}

export function createAdminBackKeyboard() {
  return new InlineKeyboard().text("⬅️ بازگشت به پنل", "admin:home");
}

export function createAdminOrdersKeyboard(
  input: CreateAdminOrdersKeyboardInput,
) {
  const keyboard = new InlineKeyboard();

  for (const order of input.orders) {
    const shortTitle =
      order.title.length > 20 ? `${order.title.slice(0, 20)}…` : order.title;

    keyboard
      .text(
        `${formatOrderStatus(order.status)} | ${shortTitle}`,
        `admin:order:${order.id}:${input.page}`,
      )
      .row();
  }

  if (input.page > 1) {
    keyboard.text("⬅️ قبلی", `admin:orders:page:${input.page - 1}`);
  }

  keyboard.text(`${input.page} از ${input.totalPages}`, "admin:noop");

  if (input.page < input.totalPages) {
    keyboard.text("بعدی ➡️", `admin:orders:page:${input.page + 1}`);
  }

  keyboard.row().text("🏠 پنل مدیریت", "admin:home");

  return keyboard;
}

export function createAdminOrderDetailsKeyboard(
  input: CreateAdminOrderDetailsKeyboardInput,
) {
  const keyboard = new InlineKeyboard();

  for (const status of input.allowedStatuses) {
    keyboard
      .text(
        formatOrderStatusButton(status),
        `admin:order-status:${input.orderId}:${status}:${input.page}`,
      )
      .row();
  }

  keyboard.text("⬅️ بازگشت به سفارش‌ها", `admin:orders:page:${input.page}`);

  return keyboard;
}
