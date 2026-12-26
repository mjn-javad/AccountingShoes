import { InlineKeyboard } from "grammy";

interface OrderButton {
  id: string;
  title: string;
}

interface CreateOrdersKeyboardInput {
  orders: OrderButton[];
  page: number;
  totalPages: number;
}

interface CreateOrderDetailsKeyboardInput {
  orderId: string;
  page: number;
  canCancel: boolean;
}

interface CreateCancelOrderKeyboardInput {
  orderId: string;
  page: number;
}

export function createOrdersKeyboard(input: CreateOrdersKeyboardInput) {
  const keyboard = new InlineKeyboard();

  for (const order of input.orders) {
    const shortTitle =
      order.title.length > 25 ? `${order.title.slice(0, 25)}…` : order.title;

    keyboard
      .text(`📦 ${shortTitle}`, `order:view:${order.id}:${input.page}`)
      .row();
  }

  if (input.page > 1) {
    keyboard.text("⬅️ قبلی", `orders:page:${input.page - 1}`);
  }

  keyboard.text(`${input.page} از ${input.totalPages}`, "orders:noop");

  if (input.page < input.totalPages) {
    keyboard.text("بعدی ➡️", `orders:page:${input.page + 1}`);
  }

  return keyboard;
}

export function createOrderDetailsKeyboard(
  input: CreateOrderDetailsKeyboardInput,
) {
  const keyboard = new InlineKeyboard();

  if (input.canCancel) {
    keyboard
      .text("❌ لغو سفارش", `order:cancel:${input.orderId}:${input.page}`)
      .row();
  }

  keyboard.text("⬅️ بازگشت به سفارش‌ها", `orders:page:${input.page}`);

  return keyboard;
}

export function createCancelOrderKeyboard(
  input: CreateCancelOrderKeyboardInput,
) {
  return new InlineKeyboard()
    .text(
      "✅ بله، لغو شود",
      `order:cancel-confirm:${input.orderId}:${input.page}`,
    )
    .row()
    .text("⬅️ خیر، بازگشت", `order:view:${input.orderId}:${input.page}`);
}

export function createBackToOrdersKeyboard(page: number) {
  return new InlineKeyboard().text(
    "📦 بازگشت به سفارش‌ها",
    `orders:page:${page}`,
  );
}
