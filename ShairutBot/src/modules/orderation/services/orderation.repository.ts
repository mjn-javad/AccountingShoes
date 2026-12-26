import { prisma } from "../../../lib/prisma.js";

import { OrderStatus } from "../../../generated/prisma/enums.js";

interface CreateOrderInput {
  telegramId: number;
  title: string;
  quantity: number;
}

interface FindOrdersPageInput {
  telegramId: number;
  skip: number;
  take: number;
}

export const orderationRepository = {
  create(input: CreateOrderInput) {
    return prisma.order.create({
      data: {
        title: input.title,
        quantity: input.quantity,

        user: {
          connect: {
            telegramId: BigInt(String(input.telegramId)),
          },
        },
      },
    });
  },

  countByTelegramId(telegramId: number) {
    return prisma.order.count({
      where: {
        user: {
          telegramId: BigInt(String(telegramId)),
        },
      },
    });
  },

  findPageByTelegramId(input: FindOrdersPageInput) {
    return prisma.order.findMany({
      where: {
        user: {
          telegramId: BigInt(String(input.telegramId)),
        },
      },

      orderBy: {
        createdAt: "desc",
      },

      skip: input.skip,
      take: input.take,
    });
  },

  findOwnedById(orderId: string, telegramId: number) {
    return prisma.order.findFirst({
      where: {
        id: orderId,

        user: {
          telegramId: BigInt(String(telegramId)),
        },
      },
    });
  },

  cancelPendingOrder(orderId: string, telegramId: number) {
    return prisma.order.updateMany({
      where: {
        id: orderId,
        status: OrderStatus.PENDING,

        user: {
          telegramId: BigInt(String(telegramId)),
        },
      },

      data: {
        status: OrderStatus.CANCELLED,
      },
    });
  },
};
