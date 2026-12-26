import { OrderStatus, UserRole } from "../../../generated/prisma/enums.js";

import { AdminError } from "../errors/admin.error.js";

import { adminRepository } from "./admin.repository.js";

const ADMIN_ORDERS_PER_PAGE = 5;

const allowedStatusTransitions: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],

  [OrderStatus.PROCESSING]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],

  [OrderStatus.COMPLETED]: [],

  [OrderStatus.CANCELLED]: [],
};

function isOrderStatus(value: string): value is OrderStatus {
  return Object.values(OrderStatus).some((status) => status === value);
}

export const adminService = {
  async isAdmin(telegramId: number) {
    const user = await adminRepository.findUserRole(telegramId);

    return user?.role === UserRole.ADMIN;
  },

  async getStats() {
    const [users, orders, pending, processing, completed, cancelled] =
      await Promise.all([
        adminRepository.countUsers(),
        adminRepository.countOrders(),

        adminRepository.countOrdersByStatus(OrderStatus.PENDING),

        adminRepository.countOrdersByStatus(OrderStatus.PROCESSING),

        adminRepository.countOrdersByStatus(OrderStatus.COMPLETED),

        adminRepository.countOrdersByStatus(OrderStatus.CANCELLED),
      ]);

    return {
      users,
      orders,
      pending,
      processing,
      completed,
      cancelled,
    };
  },

  async getOrdersPage(requestedPage: number) {
    const total = await adminRepository.countOrders();

    const totalPages = Math.max(1, Math.ceil(total / ADMIN_ORDERS_PER_PAGE));

    const normalizedPage =
      Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

    const page = Math.min(normalizedPage, totalPages);

    const orders =
      total === 0
        ? []
        : await adminRepository.findOrdersPage({
            skip: (page - 1) * ADMIN_ORDERS_PER_PAGE,

            take: ADMIN_ORDERS_PER_PAGE,
          });

    return {
      orders,
      total,
      page,
      totalPages,
    };
  },

  async getOrder(orderId: string) {
    const order = await adminRepository.findOrderById(orderId);

    if (!order) {
      throw new AdminError("ORDER_NOT_FOUND", "سفارش موردنظر پیدا نشد.");
    }

    return order;
  },

  getAllowedNextStatuses(currentStatus: OrderStatus) {
    return allowedStatusTransitions[currentStatus];
  },

  async changeOrderStatus(orderId: string, requestedStatus: string) {
    if (!isOrderStatus(requestedStatus)) {
      throw new AdminError(
        "INVALID_ORDER_STATUS",
        "وضعیت ارسال‌شده معتبر نیست.",
      );
    }

    const order = await this.getOrder(orderId);

    const allowedStatuses = allowedStatusTransitions[order.status];

    if (!allowedStatuses.includes(requestedStatus)) {
      throw new AdminError(
        "INVALID_STATUS_TRANSITION",
        "تغییر وضعیت انتخاب‌شده مجاز نیست.",
      );
    }

    const result = await adminRepository.updateOrderStatus({
      orderId,
      currentStatus: order.status,
      nextStatus: requestedStatus,
    });

    if (result.count === 0) {
      throw new AdminError(
        "ORDER_STATUS_CHANGED",
        "وضعیت سفارش قبلاً تغییر کرده است. صفحه را دوباره باز کن.",
      );
    }

    return requestedStatus;
  },
};
