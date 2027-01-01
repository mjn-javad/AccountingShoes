import { randomUUID } from "node:crypto";

import { prisma } from "../lib/prisma.js";

export type StoreCustomerStatus = "pending" | "approved" | "rejected";

export interface StoreCustomer {
  id: string;
  telegramId: string;
  name: string;
  status: StoreCustomerStatus;
  registeredAt: Date | string;
}

interface CustomerRow {
  id: string;
  telegram_id: string;
  name: string;
  status: string;
  registered_at: Date | string;
}

export interface SaleRow {
  id: string;
  sale_date: string;
  customer_name: string;
  total: number | string;
  status: string;
  payload: unknown;
}

export interface InvoiceItem {
  name?: string;
  qty?: number;
  price?: number;
}

export interface InvoicePayment {
  amount?: number;
  paidAt?: string;
  method?: string;
}

export interface InvoiceReturn {
  productName?: string;
  qty?: number;
  amount?: number;
  date?: string;
  returnedBy?: "customer" | "driver";
  driverDetails?: string;
}

export interface StoreInvoice {
  id: string;
  createdAt: string;
  customerName: string;
  total: number;
  paid: number;
  returnedTotal: number;
  paymentStatus: string;
  lost: boolean;
  deliveredByDriver: boolean;
  driverDetails: string | undefined;
  items: InvoiceItem[];
  payments: InvoicePayment[];
  returnRecords: InvoiceReturn[];
}

let tablesReady: Promise<void> | undefined;

export function parsePayload(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : {};
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function asNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export async function ensureStoreTables(): Promise<void> {
  if (!tablesReady) {
    tablesReady = (async () => {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS telegram_customers (
          id VARCHAR(160) PRIMARY KEY,
          position INT NOT NULL DEFAULT 0,
          telegram_id VARCHAR(80) NOT NULL UNIQUE,
          name VARCHAR(255) NOT NULL,
          status VARCHAR(20) NOT NULL,
          registered_at DATETIME(3) NOT NULL,
          payload JSON NOT NULL,
          updated_at DATETIME(3) NOT NULL,
          INDEX idx_telegram_status (status, registered_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS customer_notifications (
          id VARCHAR(160) PRIMARY KEY,
          position INT NOT NULL DEFAULT 0,
          telegram_id VARCHAR(80),
          channel VARCHAR(30) NOT NULL,
          message TEXT NOT NULL,
          sent_at DATETIME(3) NOT NULL,
          delivered BOOLEAN NOT NULL DEFAULT FALSE,
          payload JSON NOT NULL,
          updated_at DATETIME(3) NOT NULL,
          INDEX idx_notifications_pending (delivered, sent_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
    })().catch((error) => {
      tablesReady = undefined;
      throw error;
    });
  }
  await tablesReady;
}

function normalizeCustomer(row: CustomerRow): StoreCustomer {
  const status: StoreCustomerStatus = row.status === "approved" || row.status === "rejected"
    ? row.status
    : "pending";
  return {
    id: String(row.id),
    telegramId: String(row.telegram_id),
    name: String(row.name),
    status,
    registeredAt: row.registered_at,
  };
}

export async function getStoreCustomer(telegramId: number | string): Promise<StoreCustomer | null> {
  await ensureStoreTables();
  const rows = await prisma.$queryRawUnsafe<CustomerRow[]>(
    `SELECT id, JSON_UNQUOTE(JSON_EXTRACT(payload, '$.telegramId')) AS telegram_id,
      name, 'approved' AS status, updated_at AS registered_at
      FROM customers WHERE JSON_UNQUOTE(JSON_EXTRACT(payload, '$.telegramId')) = ? LIMIT 1`,
    String(telegramId),
  );
  return rows[0] ? normalizeCustomer(rows[0]) : null;
}

function phoneKey(phone: string | null) {
  return (phone || "").replace(/[^0-9]/g, "").replace(/^00/, "");
}

export async function linkStoreCustomer(telegramId: number, phone: string) {
  const chat = String(telegramId);
  const key = phoneKey(phone);
  if (key.length < 7 || key.length > 15) return false;
  return prisma.$transaction(async (tx) => {
    // Serialize with the dashboard's saveState transaction.
    await tx.$queryRaw`SELECT revision FROM app_settings WHERE setting_key = 'store' FOR UPDATE`;
    const rows = await tx.$queryRaw<Array<{ id: string; phone: string | null; chat: string | null }>>`
      SELECT id, phone, JSON_UNQUOTE(JSON_EXTRACT(payload, '$.telegramId')) AS chat FROM customers
    `;
    const matches = rows.filter((row) => phoneKey(row.phone) === key);
    const [customer] = matches;
    if (matches.length !== 1 || !customer) return false;
    if (customer.chat === chat) return true;
    if (customer.chat || rows.some((row) => row.chat === chat)) return false;
    await tx.$executeRaw`
      UPDATE customers SET payload = JSON_SET(payload, '$.telegramId', ${chat}), updated_at = NOW(3)
      WHERE id = ${customer.id}
    `;
    await tx.$executeRaw`
      UPDATE app_settings SET revision = revision + 1, updated_at = NOW(3) WHERE setting_key = 'store'
    `;
    return true;
  });
}

export async function registerStoreCustomer(telegramId: number | string, name: string): Promise<StoreCustomer> {
  await ensureStoreTables();
  const now = new Date();
  const id = randomUUID();
  const payload = JSON.stringify({ id, telegramId: String(telegramId), name, status: "pending", registeredAt: now.toISOString(), source: "telegram" });
  await prisma.$executeRawUnsafe(
    `INSERT INTO telegram_customers
      (id, position, telegram_id, name, status, registered_at, payload, updated_at)
     VALUES (?, 0, ?, ?, 'pending', ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = ?, status = 'pending', registered_at = ?, payload = ?, updated_at = ?`,
    id, String(telegramId), name, now, payload, now,
    name, now, payload, now,
  );
  const customer = await getStoreCustomer(telegramId);
  if (!customer) throw new Error("Customer registration could not be saved.");
  return customer;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value == null ? fallback : String(value);
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

export function normalizeInvoice(row: SaleRow): StoreInvoice {
  const payload = parsePayload(row.payload);
  const returnRecords = asArray<InvoiceReturn>(payload.returnRecords);
  const total = asNumber(payload.total ?? row.total);
  const paid = asNumber(payload.paid);
  const returnedTotal = asNumber(payload.returnedTotal) || returnRecords.reduce((sum, item) => sum + asNumber(item.amount), 0);
  const balance = Math.max(0, total - returnedTotal - paid);
  const paymentStatus = balance === 0 ? "paid" : paid > 0 ? "partial" : "unpaid";
  return {
    id: asString(payload.id, row.id),
    createdAt: asString(payload.createdAt, row.sale_date),
    customerName: asString(payload.customerName, row.customer_name),
    total,
    paid,
    returnedTotal,
    paymentStatus,
    lost: Boolean(payload.lost),
    deliveredByDriver: Boolean(payload.deliveredByDriver),
    driverDetails: payload.driverDetails == null ? undefined : asString(payload.driverDetails),
    items: asArray<InvoiceItem>(payload.items),
    payments: asArray<InvoicePayment>(payload.payments),
    returnRecords,
  };
}

export async function getCustomerInvoices(customer: StoreCustomer): Promise<StoreInvoice[]> {
  await ensureStoreTables();
  const rows = await prisma.$queryRawUnsafe<SaleRow[]>(
    `SELECT id, sale_date, customer_name, total, status, payload
       FROM sales
      WHERE customer_id = ?
         OR ((customer_id IS NULL OR customer_id = '') AND JSON_UNQUOTE(JSON_EXTRACT(payload, '$.telegramId')) = ?)
      ORDER BY sale_date DESC
      LIMIT 50`,
    customer.id,
    customer.telegramId,
  );
  return rows.map(normalizeInvoice);
}
