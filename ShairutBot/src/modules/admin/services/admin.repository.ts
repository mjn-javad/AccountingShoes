import { prisma } from "../../../lib/prisma.js";

import { OrderStatus, UserRole } from "../../../generated/prisma/enums.js";

interface FindOrdersPageInput {
  skip: number;
  take: number;
}

interface UpdateOrderStatusInput {
  orderId: string;
  currentStatus: OrderStatus;
  nextStatus: OrderStatus;
}

export const adminRepository = {
  findUserRole(telegramId: number) {
    return prisma.user.findUnique({
      where: {
        telegramId: BigInt(String(telegramId)),
      },

      select: {
        role: true,
      },
    });
  },

  countUsers() {
    return prisma.user.count();
  },

  countOrders() {
    return prisma.order.count();
  },

  countOrdersByStatus(status: OrderStatus) {
    return prisma.order.count({
      where: {
        status,
      },
    });
  },

  findOrdersPage(input: FindOrdersPageInput) {
    return prisma.order.findMany({
      include: {
        user: {
          select: {
            telegramId: true,
            username: true,
            firstName: true,
            lastName: true,
          },
        },
      },

      orderBy: {
        createdAt: "desc",
      },

      skip: input.skip,
      take: input.take,
    });
  },

  findOrderById(orderId: string) {
    return prisma.order.findUnique({
      where: {
        id: orderId,
      },

      include: {
        user: {
          select: {
            telegramId: true,
            username: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });
  },

  updateOrderStatus(input: UpdateOrderStatusInput) {
    return prisma.order.updateMany({
      where: {
        id: input.orderId,
        status: input.currentStatus,
      },

      data: {
        status: input.nextStatus,
      },
    });
  },

  isAdminRole(role: UserRole) {
    return role === UserRole.ADMIN;
  },

  get pendingStatus() {
    return OrderStatus.PENDING;
  },
};
