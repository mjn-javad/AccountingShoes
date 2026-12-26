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
