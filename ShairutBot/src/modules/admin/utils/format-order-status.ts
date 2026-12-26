import type { OrderStatus } from "../../../generated/prisma/enums.js";

export function formatOrderStatus(status: OrderStatus) {
  switch (status) {
    case "PENDING":
      return "⏳ در انتظار بررسی";

    case "PROCESSING":
      return "🔄 در حال پردازش";

    case "COMPLETED":
      return "✅ تکمیل‌شده";

    case "CANCELLED":
      return "❌ لغوشده";

    default:
      return status;
  }
}

export function formatOrderStatusButton(status: OrderStatus) {
  switch (status) {
    case "PENDING":
      return "⏳ بازگشت به انتظار";

    case "PROCESSING":
      return "🔄 شروع پردازش";

    case "COMPLETED":
      return "✅ تکمیل سفارش";

    case "CANCELLED":
      return "❌ لغو سفارش";

    default:
      return status;
  }
}
