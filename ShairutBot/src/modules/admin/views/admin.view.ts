import type { AppContext } from "../../../types/context.js";

import {
  createAdminBackKeyboard,
  createAdminOrderDetailsKeyboard,
  createAdminOrdersKeyboard,
  createAdminPanelKeyboard,
} from "../keyboards/admin.keyboard.js";

import { adminService } from "../services/admin.service.js";

import { formatOrderStatus } from "../utils/format-order-status.js";

export async function showAdminPanel(ctx: AppContext, edit = false) {
  const text = `👑 پنل مدیریت

از گزینه‌های زیر انتخاب کن:`;

  const keyboard = createAdminPanelKeyboard();

  if (edit) {
    await ctx.editMessageText(text, {
      reply_markup: keyboard,
    });
  } else {
    await ctx.reply(text, {
      reply_markup: keyboard,
    });
  }
}

export async function showAdminStats(ctx: AppContext, edit = false) {
  const stats = await adminService.getStats();

  const text = `📊 آمار ربات

👥 کاربران: ${stats.users}
📦 کل سفارش‌ها: ${stats.orders}

⏳ در انتظار: ${stats.pending}
🔄 در حال پردازش: ${stats.processing}
✅ تکمیل‌شده: ${stats.completed}
❌ لغوشده: ${stats.cancelled}`;

  const keyboard = createAdminBackKeyboard();

  if (edit) {
    await ctx.editMessageText(text, {
      reply_markup: keyboard,
    });
  } else {
    await ctx.reply(text, {
      reply_markup: keyboard,
    });
  }
}

export async function showAdminOrdersPage(
  ctx: AppContext,
  requestedPage: number,
) {
  const result = await adminService.getOrdersPage(requestedPage);

  if (result.total === 0) {
    await ctx.editMessageText(`📭 هنوز سفارشی ثبت نشده است.`, {
      reply_markup: createAdminBackKeyboard(),
    });

    return;
  }

  const text = `📦 مدیریت سفارش‌ها

    تعداد کل: ${result.total}
    صفحه ${result.page} از ${result.totalPages}

    یک سفارش را انتخاب کن:`;

  await ctx.editMessageText(text, {
    reply_markup: createAdminOrdersKeyboard({
      orders: result.orders,
      page: result.page,
      totalPages: result.totalPages,
    }),
  });
}

export async function showAdminOrderDetails(
  ctx: AppContext,
  orderId: string,
  page: number,
) {
  const order = await adminService.getOrder(orderId);

  const allowedStatuses = adminService.getAllowedNextStatuses(order.status);

  const username = order.user.username ? `@${order.user.username}` : "ندارد";

  const lastName = order.user.lastName ?? "";

  const createdAt = order.createdAt.toLocaleString("fa-IR", {
    timeZone: "Asia/Tehran",
  });

  const text = `📦 جزئیات سفارش

محصول: ${order.title}
تعداد: ${order.quantity}
وضعیت: ${formatOrderStatus(order.status)}
شناسه: ${order.id}
تاریخ: ${createdAt}

👤 اطلاعات کاربر
نام: ${order.user.firstName} ${lastName}
نام کاربری: ${username}
Telegram ID: ${order.user.telegramId.toString()}`;

  await ctx.editMessageText(text, {
    reply_markup: createAdminOrderDetailsKeyboard({
      orderId: order.id,
      page,
      allowedStatuses,
    }),
  });
}
