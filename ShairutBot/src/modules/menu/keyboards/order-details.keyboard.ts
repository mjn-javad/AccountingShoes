import { InlineKeyboard } from "grammy";

interface OrderDetailsKeyboardInput {
  orderId: string;
  page: number;
  canCancel: boolean;
}

export function createOrderDetailsKeyboard(input: OrderDetailsKeyboardInput) {
  const keyboard = new InlineKeyboard();

  if (input.canCancel) {
    keyboard
      .text("❌ لغو سفارش", `order:cancel:${input.orderId}:${input.page}`)
      .row();
  }

  keyboard.text("⬅️ بازگشت به سفارش‌ها", `orders:page:${input.page}`);

  return keyboard;
}
