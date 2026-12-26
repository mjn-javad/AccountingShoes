import { userService } from "../../user/services/user.service.js";
import { OrderationError } from "../errors/orderation.errors.js";

import { orderationRepository } from "./orderation.repository.js";

const ORDERS_PER_PAGE = 5;

interface CreateOrderInput {
  telegramId: number;
  title: string;
  quantity: number;
}

export const orderationService = {
  async createOrder(input: CreateOrderInput) {
    const title = input.title.trim();

    if (title.length < 2 || title.length > 100) {
      throw new OrderationError(
        "INVALID_PRODUCT_NAME",
        "❌ نام محصول باید بین ۲ تا ۱۰۰ کاراکتر باشد.",
      );
    }

    if (
      !Number.isInteger(input.quantity) ||
      input.quantity < 1 ||
      input.quantity > 100
    ) {
      throw new OrderationError(
        "INVALID_QUANTITY",
        "❌ تعداد محصول باید عددی بین ۱ تا ۱۰۰ باشد.",
      );
    }

    const user = await userService.findByTelegramId(input.telegramId);

    if (!user) {
      throw new OrderationError(
        "USER_NOT_FOUND",
        "❌ ابتدا دستور /start را اجرا کن.",
      );
    }

    return orderationRepository.create({
      telegramId: input.telegramId,
      title,
      quantity: input.quantity,
    });
  },

  async getUserOrdersPage(telegramId: number, requestedPage: number) {
    const total = await orderationRepository.countByTelegramId(telegramId);

    const totalPages = Math.max(1, Math.ceil(total / ORDERS_PER_PAGE));

    const validRequestedPage =
      Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;

    const page = Math.min(validRequestedPage, totalPages);

    const skip = (page - 1) * ORDERS_PER_PAGE;

    const orders =
      total === 0
        ? []
        : await orderationRepository.findPageByTelegramId({
            telegramId,
            skip,
            take: ORDERS_PER_PAGE,
          });

    return {
      orders,
      total,
      page,
      totalPages,
    };
  },

  async getUserOrder(orderId: string, telegramId: number) {
    const order = await orderationRepository.findOwnedById(orderId, telegramId);

    if (!order) {
      throw new OrderationError(
        "ORDER_NOT_FOUND",
        "❌ سفارش موردنظر پیدا نشد.",
      );
    }

    return order;
  },

  async cancelOrder(orderId: string, telegramId: number) {
    const result = await orderationRepository.cancelPendingOrder(
      orderId,
      telegramId,
    );

    if (result.count === 0) {
      throw new OrderationError(
        "ORDER_CANNOT_BE_CANCELLED",
        "❌ سفارش پیدا نشد یا دیگر قابل لغو نیست.",
      );
    }
  },
};
