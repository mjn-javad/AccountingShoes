import "dotenv/config";

import { prisma } from "../src/lib/prisma.js";
import { ensureStoreTables } from "../src/store/store.service.js";

interface CountRow {
  total: bigint | number | string;
}

async function count(table: "telegram_customers" | "sales" | "customer_notifications"): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<CountRow[]>(`SELECT COUNT(*) total FROM ${table}`);
  return Number(rows[0]?.total || 0);
}

try {
  if (!process.env.BOT_TOKEN) throw new Error("BOT_TOKEN is missing from .env");
  await ensureStoreTables();
  const [customers, invoices, notifications] = await Promise.all([
    count("telegram_customers"),
    count("sales"),
    count("customer_notifications"),
  ]);
  console.log("Solekeeper bot configuration: OK");
  console.log(`Registrations: ${customers}`);
  console.log(`Invoices: ${invoices}`);
  console.log(`Telegram notification records: ${notifications}`);
} finally {
  await prisma.$disconnect();
}
