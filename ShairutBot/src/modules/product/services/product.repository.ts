import type { Prisma } from "../../../generated/prisma/client.js";

import { prisma } from "../../../lib/prisma.js";

export const productRepository = {
  findBySlug(slug: string) {
    return prisma.shoe.findUnique({
      where: {
        slug,
      },
    });
  },

  create(data: Prisma.ShoeCreateInput) {
    return prisma.shoe.create({
      data,
    });
  },
};
