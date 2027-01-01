import mysql from "mysql2/promise";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { rebuildCustomerJournal, readCustomerJournal } from "./customer-journal.mjs";

const envFile = resolve(process.env.HESABYAR_ENV_FILE || (process.env.NODE_ENV === "test" ? ".env.test" : ".env"));
try { process.loadEnvFile(envFile); } catch (error) { if (error?.code !== "ENOENT") console.warn(`Environment file could not be read: ${error.message}`); }

export const DATA_DIR = resolve(process.env.HESABYAR_DATA_DIR || "data");
export const BACKUP_DIR = resolve(DATA_DIR, "backups");
export const DATABASE_URL = process.env.HESABYAR_DATABASE_URL || process.env.DATABASE_URL || "";
export const DATABASE_ENGINE = "MySQL";
mkdirSync(DATA_DIR, { recursive: true });

let pool = null;
let initializedPromise = null;

function connectionParts(includeDatabase = true) {
  const raw = DATABASE_URL || "mysql://root@127.0.0.1:3306/solekeeper";
  const parsed = new URL(raw);
  return { host: parsed.hostname || "127.0.0.1", port: Number(parsed.port || 3306), user: decodeURIComponent(parsed.username || "root"), password: decodeURIComponent(parsed.password || ""), database: includeDatabase ? decodeURIComponent(parsed.pathname.replace(/^\//, "") || "solekeeper") : undefined };
}

function getPool() {
  if (!pool) {
    const details = connectionParts();
    pool = mysql.createPool({ ...details, waitForConnections: true, connectionLimit: Number(process.env.HESABYAR_DB_POOL_SIZE || 10), queueLimit: 0, timezone: "Z", charset: "utf8mb4", allowPublicKeyRetrieval: details.host === "127.0.0.1" || details.host === "localhost" });
  }
  return pool;
}

const mysqlSql = (sql) => String(sql)
  .replace(/::jsonb|::int|::bigint|::text/g, "")
  .replace(/IS NOT DISTINCT FROM/gi, "<=>")
  .replace(/\$(\d+)/g, "?");

async function execute(executor, sql, values = []) {
  const result = await executor.query(mysqlSql(sql), values);
  if (!Array.isArray(result)) return result;
  const [rows] = result;
  return { rows: Array.isArray(rows) ? rows : [], rowCount: Number(rows?.affectedRows ?? rows?.length ?? 0), raw: rows };
}

export async function query(text, values = [], executor = getPool()) { return execute(executor, text, values); }

function adaptConnection(connection) {
  return { query: (sql, values = []) => execute(connection, sql, values), release: () => connection.release() };
}

const wait = (milliseconds) => new Promise((resolveWait) => setTimeout(resolveWait, milliseconds));

export async function withTransaction(work, options = {}) {
  const retries = options.retries ?? 2;
  for (let attempt = 0; ; attempt += 1) {
    const connection = await getPool().getConnection();
    const client = adaptConnection(connection);
    try {
      if (options.isolation) await client.query(`SET TRANSACTION ISOLATION LEVEL ${options.isolation.replace("READ COMMITTED", "READ COMMITTED")}`);
      await connection.beginTransaction();
      const result = await work(client);
      await connection.commit();
      return result;
    } catch (error) {
      try { await connection.rollback(); } catch { /* preserve root error */ }
      if (["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(String(error?.code)) && attempt < retries) { await wait(40 * (attempt + 1)); continue; }
      throw error;
    } finally { connection.release(); }
  }
}

export function hashPassword(password, salt = randomBytes(16).toString("hex")) { return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`; }
export function verifyPassword(password, stored) { const [salt, hash] = String(stored || "").split(":"); if (!salt || !hash) return false; const calculated = Buffer.from(hashPassword(password, salt).split(":")[1], "hex"); const expected = Buffer.from(hash, "hex"); return calculated.length === expected.length && timingSafeEqual(calculated, expected); }
export const tokenHash = (token) => createHash("sha256").update(token).digest("hex");

const stateTableSql = [
  `CREATE TABLE IF NOT EXISTS schema_migrations (version INT PRIMARY KEY, applied_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS users (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, username VARCHAR(80) NOT NULL UNIQUE, display_name VARCHAR(160) NOT NULL, role VARCHAR(20) NOT NULL, password_hash VARCHAR(300) NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, must_change_password BOOLEAN NOT NULL DEFAULT TRUE, created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash CHAR(64) PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, expires_at DATETIME(3) NOT NULL, created_at DATETIME(3) NOT NULL, CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE, INDEX idx_sessions_expires (expires_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS app_settings (setting_key VARCHAR(80) PRIMARY KEY, setting_value JSON NULL, revision BIGINT NOT NULL DEFAULT 0, updated_at DATETIME(3) NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS products (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, barcode VARCHAR(128), product_code VARCHAR(128), name VARCHAR(255) NOT NULL, category VARCHAR(255), color VARCHAR(160), stock DECIMAL(20,3) NOT NULL DEFAULT 0, sell_price DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_products_name (name), INDEX idx_products_code_color (product_code,color), UNIQUE KEY uq_products_barcode (barcode)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS brands (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, name VARCHAR(255) NOT NULL, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, UNIQUE KEY uq_brands_name (name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS product_images (product_id VARCHAR(160) PRIMARY KEY, mime_type VARCHAR(80) NOT NULL, image_data MEDIUMBLOB NOT NULL, size_bytes INT UNSIGNED NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS customers (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, name VARCHAR(255) NOT NULL, phone VARCHAR(80), debt DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_customers_name (name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS customer_statement_days (
    customer_id VARCHAR(160) NOT NULL, day DATE NOT NULL,
    goods_cents BIGINT NOT NULL, paid_cents BIGINT NOT NULL, events JSON NOT NULL,
    PRIMARY KEY (customer_id,day)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS customer_account_payments (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, customer_id VARCHAR(160) NOT NULL, paid_at DATETIME(3) NOT NULL, amount DECIMAL(20,2) NOT NULL, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_account_payments_customer (customer_id,paid_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS suppliers (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, name VARCHAR(255) NOT NULL, phone VARCHAR(80), debt DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sales (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, sale_date VARCHAR(40) NOT NULL, customer_id VARCHAR(160), customer_name VARCHAR(255), total DECIMAL(20,2) NOT NULL DEFAULT 0, payment VARCHAR(40), status VARCHAR(30) NOT NULL, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_sales_date (sale_date), INDEX idx_sales_customer (customer_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS held_sales (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, held_at VARCHAR(40) NOT NULL, label VARCHAR(255) NOT NULL, total DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS expenses (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, expense_date VARCHAR(40) NOT NULL, category VARCHAR(255), amount DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS purchase_invoices (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, purchase_date VARCHAR(40) NOT NULL, supplier_id VARCHAR(160), supplier_name VARCHAR(255), total DECIMAL(20,2) NOT NULL DEFAULT 0, debt DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS stock_batches (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, product_id VARCHAR(160), expiry_date VARCHAR(40), qty DECIMAL(20,3) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS stock_movements (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, movement_date VARCHAR(40) NOT NULL, product_id VARCHAR(160), movement_type VARCHAR(80), qty DECIMAL(20,3) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS financial_transactions (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, transaction_date VARCHAR(40) NOT NULL, party VARCHAR(40), party_id VARCHAR(160), amount DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS checks_book (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, due_date VARCHAR(40) NOT NULL, status VARCHAR(80), amount DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS employees (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, name VARCHAR(255) NOT NULL, role VARCHAR(80), active BOOLEAN NOT NULL, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS stock_audits (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, audit_date VARCHAR(40) NOT NULL, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS cash_closes (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, close_date VARCHAR(40) NOT NULL UNIQUE, difference DECIMAL(20,2) NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS legacy_purchases (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, purchase_date VARCHAR(40) NOT NULL, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS telegram_users (id VARCHAR(191) PRIMARY KEY, telegram_id BIGINT NOT NULL UNIQUE, username VARCHAR(255), first_name VARCHAR(255) NOT NULL, last_name VARCHAR(255), language_code VARCHAR(20), role VARCHAR(20) NOT NULL DEFAULT 'USER', locale VARCHAR(20), created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS orders (id VARCHAR(191) PRIMARY KEY, title VARCHAR(255) NOT NULL, quantity INT NOT NULL, status VARCHAR(30) NOT NULL DEFAULT 'PENDING', user_id VARCHAR(191) NOT NULL, created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_orders_user (user_id), CONSTRAINT fk_orders_telegram_user FOREIGN KEY (user_id) REFERENCES telegram_users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS telegram_customers (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, telegram_id VARCHAR(80) NOT NULL UNIQUE, name VARCHAR(255) NOT NULL, status VARCHAR(20) NOT NULL, registered_at DATETIME(3) NOT NULL, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_telegram_status (status, registered_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS customer_notifications (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, telegram_id VARCHAR(80), channel VARCHAR(30) NOT NULL, message TEXT NOT NULL, sent_at DATETIME(3) NOT NULL, delivered BOOLEAN NOT NULL DEFAULT FALSE, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_notifications_telegram (telegram_id, sent_at), INDEX idx_notifications_pending (delivered, sent_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS reminder_campaigns (id VARCHAR(160) PRIMARY KEY, position INT NOT NULL, created_at DATETIME(3) NOT NULL, message TEXT NOT NULL, recipient_count INT NOT NULL DEFAULT 0, payload JSON NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_reminder_campaigns_created (created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sale_items (id VARCHAR(160) PRIMARY KEY, sale_id VARCHAR(160) NOT NULL, product_id VARCHAR(160), name VARCHAR(255) NOT NULL, qty DECIMAL(20,3) NOT NULL, price DECIMAL(20,2) NOT NULL, returned_qty DECIMAL(20,3) NOT NULL DEFAULT 0, created_at DATETIME(3) NOT NULL, INDEX idx_sale_items_sale (sale_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sale_payments (id VARCHAR(160) PRIMARY KEY, sale_id VARCHAR(160) NOT NULL, amount DECIMAL(20,2) NOT NULL, method VARCHAR(40) NOT NULL, paid_at DATETIME(3) NOT NULL, note VARCHAR(500), INDEX idx_sale_payments_sale (sale_id, paid_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sale_returns (id VARCHAR(160) PRIMARY KEY, sale_id VARCHAR(160) NOT NULL, sale_item_id VARCHAR(160), product_id VARCHAR(160), product_name VARCHAR(255) NOT NULL, qty DECIMAL(20,3) NOT NULL, amount DECIMAL(20,2) NOT NULL, returned_at DATETIME(3) NOT NULL, note VARCHAR(500), INDEX idx_sale_returns_sale (sale_id, returned_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS sale_events (id VARCHAR(160) PRIMARY KEY, sale_id VARCHAR(160) NOT NULL, event_type VARCHAR(40) NOT NULL, event_at DATETIME(3) NOT NULL, payload JSON NOT NULL, INDEX idx_sale_events_sale (sale_id, event_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS audit_logs (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NULL, action VARCHAR(80) NOT NULL, entity_type VARCHAR(80), entity_id VARCHAR(160), details JSON NULL, created_at DATETIME(3) NOT NULL, INDEX idx_audit_created (created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS system_errors (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, request_id VARCHAR(80), code VARCHAR(80) NOT NULL, message VARCHAR(2000) NOT NULL, context JSON NULL, created_at DATETIME(3) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS ai_commands (id VARCHAR(80) PRIMARY KEY, user_id BIGINT UNSIGNED NULL, command_text TEXT NOT NULL, status VARCHAR(40) NOT NULL, result_payload JSON NULL, error_message VARCHAR(2000) NULL, created_at DATETIME(3) NOT NULL, updated_at DATETIME(3) NOT NULL, INDEX idx_ai_commands_created (created_at), CONSTRAINT fk_ai_commands_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];

export const STATE_CONFIGS = Object.freeze({
  products: { table: "products", names: ["barcode", "product_code", "name", "category", "color", "stock", "sell_price"], cols: (item) => [item.barcode || null, item.code || null, item.name || "", item.category || "", item.color || "", Number(item.stock || 0), Number(item.sellPrice || 0)] },
  brands: { table: "brands", names: ["name"], cols: (item) => [item.name || ""] },
  customers: { table: "customers", names: ["name", "phone", "debt"], cols: (item) => [item.name || "", item.phone || "", Number(item.debt || 0)] },
  accountPayments: { table: "customer_account_payments", names: ["customer_id", "paid_at", "amount"], cols: (item) => [String(item.customerId || ""), toDbDate(item.paidAt), Number(item.amount || 0)] },
  telegramCustomers: { table: "telegram_customers", names: ["telegram_id", "name", "status", "registered_at"], cols: (item) => [String(item.telegramId || ""), item.name || "", ["pending", "approved", "rejected"].includes(item.status) ? item.status : "pending", toDbDate(item.registeredAt)] },
  suppliers: { table: "suppliers", names: ["name", "phone", "debt"], cols: (item) => [item.name || "", item.phone || "", Number(item.debt || 0)] },
  sales: { table: "sales", names: ["sale_date", "customer_id", "customer_name", "total", "payment", "status"], cols: (item) => [item.date || "", item.customerId == null ? null : String(item.customerId), item.customerName || "", Number(item.total || 0), item.payment || item.paymentStatus || "", item.returned ? "returned" : item.returnRecords?.length ? "partial" : "final"] },
  heldSales: { table: "held_sales", names: ["held_at", "label", "total"], cols: (item) => [item.heldAt || "", item.label || "Held sale", Number((item.items || []).reduce((sum, line) => sum + Number(line.price || 0) * Number(line.qty || 0), 0))] },
  expenses: { table: "expenses", names: ["expense_date", "category", "amount"], cols: (item) => [item.date || "", item.category || "", Number(item.amount || 0)] },
  purchaseInvoices: { table: "purchase_invoices", names: ["purchase_date", "supplier_id", "supplier_name", "total", "debt"], cols: (item) => [item.date || "", item.supplierId == null ? null : String(item.supplierId), item.supplierName || "", Number(item.total || 0), Number(item.debt || 0)] },
  stockBatches: { table: "stock_batches", names: ["product_id", "expiry_date", "qty"], cols: (item) => [item.productId == null ? null : String(item.productId), item.expiryDate || "", Number(item.qty || 0)] },
  stockMovements: { table: "stock_movements", names: ["movement_date", "product_id", "movement_type", "qty"], cols: (item) => [item.date || "", item.productId == null ? null : String(item.productId), item.type || "", Number(item.qty || 0)] },
  transactions: { table: "financial_transactions", names: ["transaction_date", "party", "party_id", "amount"], cols: (item) => [item.date || "", item.party || "", item.partyId == null ? null : String(item.partyId), Number(item.amount || 0)] },
  notifications: { table: "customer_notifications", names: ["telegram_id", "channel", "message", "sent_at", "delivered"], cols: (item) => [String(item.telegramId || ""), item.channel || "telegram", item.message || "", toDbDate(item.sentAt), Boolean(item.delivered)] },
  reminderCampaigns: { table: "reminder_campaigns", names: ["created_at", "message", "recipient_count"], cols: (item) => [toDbDate(item.createdAt), item.message || "", Number(item.recipientCount || 0)] },
  checks: { table: "checks_book", names: ["due_date", "status", "amount"], cols: (item) => [item.dueDate || "", item.status || "", Number(item.amount || 0)] },
  employees: { table: "employees", names: ["name", "role", "active"], cols: (item) => [item.name || "", item.role || "", Boolean(item.active)] },
  stockAudits: { table: "stock_audits", names: ["audit_date"], cols: (item) => [item.date || ""] },
  cashCloses: { table: "cash_closes", names: ["close_date", "difference"], cols: (item) => [item.date || "", Number(item.difference || 0)] },
  purchases: { table: "legacy_purchases", names: ["purchase_date"], cols: (item) => [item.date || ""] },
});
export const STATE_ARRAY_KEYS = Object.freeze(Object.keys(STATE_CONFIGS));

function toDbDate(value = new Date()) { const date = value instanceof Date ? value : new Date(value || Date.now()); return Number.isNaN(date.getTime()) ? new Date() : date; }
function fromDbDate(value) { return value instanceof Date ? value.toISOString() : value ? new Date(value).toISOString() : null; }
const asPayload = (value) => typeof value === "string" ? JSON.parse(value) : (value || {});
const normalizeOptionalStateArrays = (state) => ({ ...state, brands: Array.isArray(state?.brands) ? state.brands : [], accountPayments: Array.isArray(state?.accountPayments) ? state.accountPayments : [], telegramCustomers: Array.isArray(state?.telegramCustomers) ? state.telegramCustomers : [], notifications: Array.isArray(state?.notifications) ? state.notifications : [], reminderCampaigns: Array.isArray(state?.reminderCampaigns) ? state.reminderCampaigns : [] });
const isFiniteNonNegative = (value) => Number.isFinite(Number(value)) && Number(value) >= 0;
const normalizedKey = (value) => String(value || "").trim().toLocaleLowerCase("en-US");

export function validateState(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Invalid state object." };
  const state = normalizeOptionalStateArrays(input);
  if (!state.settings || typeof state.settings !== "object" || Array.isArray(state.settings)) return { ok: false, error: "Invalid store settings." };
  for (const key of STATE_ARRAY_KEYS) { if (!Array.isArray(state[key])) return { ok: false, error: `State section ${key} must be an array.` }; const ids = new Set(); for (const item of state[key]) { if (!item || typeof item !== "object" || item.id == null) return { ok: false, error: `State section ${key} contains an item without an id.` }; const itemId = String(item.id).trim(); if (!itemId || ids.has(itemId)) return { ok: false, error: `Duplicate id in state section ${key}.` }; ids.add(itemId); } }
  const barcodes = new Set();
  const codeColors = new Set();
  for (const product of state.products) {
    const barcode = String(product.barcode || "").trim();
    if (barcode && barcodes.has(barcode)) return { ok: false, error: "Product barcodes must be unique." };
    if (barcode) barcodes.add(barcode);
    if (!String(product.name || "").trim()) return { ok: false, error: "Product name is required." };
    if (!isFiniteNonNegative(product.sellPrice ?? 0)) return { ok: false, error: "Product price is invalid." };
    const code = normalizedKey(product.code);
    if (code) {
      const codeColor = `${code}\u0000${normalizedKey(product.color)}`;
      if (codeColors.has(codeColor)) return { ok: false, error: "A shoe code and color combination must be unique." };
      codeColors.add(codeColor);
    }
  }
  const brandNames = new Set();
  for (const brand of state.brands) {
    const name = normalizedKey(brand.name);
    if (!name) return { ok: false, error: "Brand name is required." };
    if (brandNames.has(name)) return { ok: false, error: "Brand names must be unique." };
    brandNames.add(name);
  }
  for (const customer of state.customers) { if (!String(customer.name || "").trim() || !isFiniteNonNegative(customer.debt) || !isFiniteNonNegative(customer.credit ?? 0) || !isFiniteNonNegative(customer.totalBuy)) return { ok: false, error: "Customer data is invalid." }; }
  const customerCodes = new Set();
  const customerChats = new Set();
  for (const customer of state.customers) {
    const code = String(customer.code ?? "").trim().toLowerCase();
    const chat = String(customer.telegramId ?? "").trim();
    if (code.length > 64 || (customer.phone && !/^\+?[\d ()-]{7,25}$/.test(customer.phone)))
      return { ok: false, error: "Customer code or phone is invalid." };
    if ((code && customerCodes.has(code)) || (chat && customerChats.has(chat)))
      return { ok: false, error: "Customer codes and Telegram chat IDs must be unique." };
    if (code) customerCodes.add(code);
    if (chat) customerChats.add(chat);
  }
  for (const payment of state.accountPayments) { if (!payment.customerId || !isFiniteNonNegative(payment.amount) || !isFiniteNonNegative(payment.allocatedAmount) || !isFiniteNonNegative(payment.creditAmount)) return { ok: false, error: "Customer account payment is invalid." }; }
  for (const sale of state.sales) { if (!isFiniteNonNegative(sale.total) || !Array.isArray(sale.items) || sale.items.some((item) => !isFiniteNonNegative(item.qty) || !isFiniteNonNegative(item.price))) return { ok: false, error: "Sale data is invalid." }; if (sale.returnRecords != null && (!Array.isArray(sale.returnRecords) || sale.returnRecords.some((item) => !item || !isFiniteNonNegative(item.qty) || !isFiniteNonNegative(item.amount)))) return { ok: false, error: "Return data is invalid." }; }
  for (const transaction of state.transactions) if (!isFiniteNonNegative(transaction.amount)) return { ok: false, error: "Transaction data is invalid." };
  return { ok: true };
}

export async function initializeDatabase() {
  if (initializedPromise) return initializedPromise;
  initializedPromise = (async () => {
    // The setup script creates the database and grants the app user only
    // database-scoped privileges. The application must never need global
    // CREATE DATABASE permission at runtime.
    const client = await getPool().getConnection();
    try {
      for (const statement of stateTableSql) await client.query(statement);
      const [refreshColumns] = await client.query("SHOW COLUMNS FROM sessions LIKE 'refresh_hash'");
      if (!refreshColumns.length) await client.query("ALTER TABLE sessions ADD COLUMN refresh_hash CHAR(64) NULL UNIQUE");
      const [productColumns] = await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='products'");
      const productColumnNames = new Set(productColumns.map((row) => String(row.column_name ?? row.COLUMN_NAME).toLowerCase()));
      if (!productColumnNames.has("product_code")) await client.query("ALTER TABLE products ADD COLUMN product_code VARCHAR(128) NULL AFTER barcode");
      if (!productColumnNames.has("color")) await client.query("ALTER TABLE products ADD COLUMN color VARCHAR(160) NULL AFTER category");
      const [productIndexes] = await client.query("SELECT index_name FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='products'");
      if (!productIndexes.some((row) => (row.index_name ?? row.INDEX_NAME) === "idx_products_code_color")) await client.query("CREATE INDEX idx_products_code_color ON products(product_code,color)");
      const [brandMigration] = await client.query("SELECT version FROM schema_migrations WHERE version=3");
      if (!brandMigration.length) {
        const brandNames = ["Cristian Louboutin", "Dior", "Dolce Gabbana", "Fendi", "Hermes", "Loro Piana", "Louis Vuitton", "Prada", "Santony", "Valentino", "Zegna", "Aquazzura", "Chanel", "Gucci", "IWC", "Jimmy Choo", "YSL"];
        const now = new Date();
        for (const [position, name] of brandNames.entries()) {
          const id = `brand-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
          await client.query("INSERT IGNORE INTO brands(id,position,name,payload,updated_at) VALUES(?,?,?,?,?)", [id, position, name, JSON.stringify({ id, name }), now]);
        }
        await client.query("INSERT INTO schema_migrations(version,applied_at) VALUES(3,NOW())");
      }
      await client.query(`CREATE OR REPLACE VIEW ai_customers AS
        SELECT id,name,NULLIF(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.code')), 'null') AS customer_code,
          COALESCE(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.aliases')),'[]') aliases
        FROM customers`);
      await client.query(`CREATE OR REPLACE VIEW ai_products AS
        SELECT id,product_code code,name,
          COALESCE(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.brand')),'') brand,
          color,sell_price,COALESCE(JSON_UNQUOTE(JSON_EXTRACT(payload,'$.aliases')),'[]') aliases
        FROM products`);
      await client.query("INSERT IGNORE INTO app_settings(setting_key,setting_value,revision,updated_at) VALUES('store',NULL,0,NULL)");
      await client.beginTransaction();
      try {
        await client.query("SELECT revision FROM app_settings WHERE setting_key='store' FOR UPDATE");
        const [journalMigration] = await client.query("SELECT version FROM schema_migrations WHERE version=4");
        if (!journalMigration.length) {
          await rebuildCustomerJournal(adaptConnection(client), await loadState(client));
          await client.query("INSERT INTO schema_migrations(version,applied_at) VALUES(4,NOW())");
        }
        await client.commit();
      } catch (error) {
        await client.rollback();
        throw error;
      }
      const [users] = await client.query("SELECT COUNT(*) count FROM users");
      if (Number(users[0].count) === 0) { const now = new Date(); await client.query("INSERT INTO users(username,display_name,role,password_hash,active,must_change_password,created_at,updated_at) VALUES(?,?,?,?,TRUE,TRUE,?,?)", ["admin", "Store owner", "manager", hashPassword("123456"), now, now]); }
      await client.query("DELETE FROM sessions WHERE expires_at <= NOW()");
      await client.query("INSERT IGNORE INTO schema_migrations(version,applied_at) VALUES(2,NOW())");
    } finally { client.release(); }
  })().catch((error) => { initializedPromise = null; throw error; });
  return initializedPromise;
}

async function insertStateRows(client, state, now) {
  for (const [key, config] of Object.entries(STATE_CONFIGS)) { const items = state[key] || []; for (let offset = 0; offset < items.length; offset += 250) { const chunk = items.slice(offset, offset + 250); const columns = ["id", "position", ...config.names, "payload", "updated_at"]; const values = []; const rowMarks = chunk.map((item, index) => { const row = [String(item.id), offset + index, ...config.cols(item), JSON.stringify(item), now]; values.push(...row); return `(${row.map(() => "?").join(",")})`; }); await client.query(`INSERT INTO ${config.table}(${columns.join(",")}) VALUES ${rowMarks.join(",")}`, values); } }
}

async function syncDomainTables(client, state) {
  await client.query("DELETE FROM sale_items"); await client.query("DELETE FROM sale_payments"); await client.query("DELETE FROM sale_returns"); await client.query("DELETE FROM sale_events");
  for (const sale of state.sales || []) {
    for (const [index, item] of (sale.items || []).entries()) { const itemId = `${sale.id}:${String(item.id || index)}`; const returnedQty = (sale.returnRecords || []).filter((entry) => entry.saleItemId ? String(entry.saleItemId) === String(item.id) : String(entry.productId) === String(item.productId)).reduce((sum, entry) => sum + Number(entry.qty || 0), 0); await client.query("INSERT INTO sale_items(id,sale_id,product_id,name,qty,price,returned_qty,created_at) VALUES(?,?,?,?,?,?,?,?)", [itemId, String(sale.id), item.productId == null ? null : String(item.productId), item.name || "Item", Number(item.qty || 0), Number(item.price || 0), returnedQty, toDbDate(sale.createdAt || sale.date)]); }
    const payments = Array.isArray(sale.payments) ? sale.payments : (Number(sale.paid || 0) > 0 ? [{ id: `${sale.id}:initial-payment`, amount: sale.paid, method: sale.paymentMethod || "other", paidAt: sale.createdAt || sale.date, note: "Initial invoice payment" }] : []);
    for (const payment of payments) {
      const paymentId = String(payment.id || `${sale.id}:${payment.paidAt}`);
      const paidAt = toDbDate(payment.paidAt);
      await client.query("INSERT INTO sale_payments(id,sale_id,amount,method,paid_at,note) VALUES(?,?,?,?,?,?)", [paymentId, String(sale.id), Number(payment.amount || 0), payment.method || "other", paidAt, payment.note || null]);
      await client.query("INSERT INTO sale_events(id,sale_id,event_type,event_at,payload) VALUES(?,?,?,?,?)", [`${paymentId}:paid`, String(sale.id), "payment", paidAt, JSON.stringify(payment)]);
    }
    await client.query("INSERT INTO sale_events(id,sale_id,event_type,event_at,payload) VALUES(?,?,?,?,?)", [`${sale.id}:created`, String(sale.id), "created", toDbDate(sale.createdAt || sale.date), JSON.stringify(sale)]);
    for (const entry of sale.returnRecords || []) {
      const returnedAt = toDbDate(entry.date || entry.returnedAt);
      await client.query("INSERT INTO sale_returns(id,sale_id,sale_item_id,product_id,product_name,qty,amount,returned_at,note) VALUES(?,?,?,?,?,?,?,?,?)", [String(entry.id), String(sale.id), entry.saleItemId || null, entry.productId == null ? null : String(entry.productId), entry.productName || "Item", Number(entry.qty || 0), Number(entry.amount || 0), returnedAt, entry.note || null]);
      await client.query("INSERT INTO sale_events(id,sale_id,event_type,event_at,payload) VALUES(?,?,?,?,?)", [`${entry.id}:returned`, String(sale.id), "return", returnedAt, JSON.stringify(entry)]);
    }
  }
}

async function replaceStateRows(client, state, now) {
  // Notification delivery is owned by the Telegram worker. A browser can hold
  // a stale `delivered: false` value after the worker has sent a message, so
  // preserve the authoritative database value while this transaction locks
  // and replaces the state rows.
  const deliveredRows = await client.query(
    "SELECT id,delivered FROM customer_notifications FOR UPDATE",
  );
  const deliveredIds = new Set(deliveredRows.rows.filter((row) => Boolean(row.delivered)).map((row) => String(row.id)));
  const stateToSave = {
    ...state,
    notifications: (state.notifications || []).map((notification) => ({
      ...notification,
      delivered: Boolean(notification.delivered) || deliveredIds.has(String(notification.id)),
    })),
  };

  for (const config of Object.values(STATE_CONFIGS)) await client.query(`DELETE FROM ${config.table}`);
  await insertStateRows(client, stateToSave, now);
  await client.query("DELETE image FROM product_images image LEFT JOIN products product ON product.id=image.product_id WHERE product.id IS NULL");
  await syncDomainTables(client, stateToSave);
  await rebuildCustomerJournal(client, stateToSave);
}

export async function loadCustomerStatement(id, options) {
  return withTransaction(async (client) => {
    const customer = (await client.query("SELECT id,name FROM customers WHERE id=?", [id])).rows[0];
    if (!customer) return null;
    return { customer, ...await readCustomerJournal(client, id, options) };
  }, { isolation: "REPEATABLE READ" });
}

export async function getProductImage(productId) {
  await initializeDatabase();
  return (await query("SELECT mime_type,image_data,size_bytes,updated_at FROM product_images WHERE product_id=?", [String(productId)])).rows[0] || null;
}

export async function saveProductImage(productId, mimeType, imageData) {
  await initializeDatabase();
  const now = new Date();
  await query(
    "INSERT INTO product_images(product_id,mime_type,image_data,size_bytes,updated_at) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE mime_type=VALUES(mime_type),image_data=VALUES(image_data),size_bytes=VALUES(size_bytes),updated_at=VALUES(updated_at)",
    [String(productId), String(mimeType), imageData, imageData.length, now],
  );
  return { sizeBytes: imageData.length, updatedAt: now.toISOString() };
}

export async function loadState(executor = getPool()) {
  const state = {};
  for (const [key, config] of Object.entries(STATE_CONFIGS)) {
    if (key === "telegramCustomers") {
      const result = await query("SELECT id,telegram_id,name,status,registered_at,payload FROM telegram_customers ORDER BY position ASC,registered_at ASC", [], executor);
      state[key] = result.rows.map((row) => ({
        ...asPayload(row.payload),
        id: String(row.id),
        telegramId: String(row.telegram_id),
        name: String(row.name),
        status: ["pending", "approved", "rejected"].includes(row.status) ? row.status : "pending",
        registeredAt: fromDbDate(row.registered_at),
      }));
      continue;
    }
    if (key === "notifications") {
      const result = await query(`SELECT payload,delivered FROM ${config.table} ORDER BY position ASC`, [], executor);
      state[key] = result.rows.map((row) => ({ ...asPayload(row.payload), delivered: Boolean(row.delivered) }));
      continue;
    }
    const result = await query(`SELECT payload FROM ${config.table} ORDER BY position ASC`, [], executor);
    state[key] = result.rows.map((row) => asPayload(row.payload));
  }
  const settings = (await query("SELECT setting_value,updated_at,revision FROM app_settings WHERE setting_key='store'", [], executor)).rows[0]; state.settings = settings?.setting_value ? asPayload(settings.setting_value) : {}; state.databaseMeta = { engine: DATABASE_ENGINE, savedAt: settings?.updated_at ? fromDbDate(settings.updated_at) : null, revision: Number(settings?.revision || 0) }; return state;
}
export function hasStoreData(state) { return Boolean(Number(state.databaseMeta?.revision || 0) > 0 || STATE_ARRAY_KEYS.some((key) => state[key]?.length > 0)); }

export async function saveState(input, userId, expectedRevision = null, { requireSinglePair = false } = {}) {
  const state = normalizeOptionalStateArrays(input); const validation = validateState(state); if (!validation.ok) throw Object.assign(new Error(validation.error), { code: "INVALID_STATE", statusCode: 400 });
  return withTransaction(async (client) => {
    const metadata = (await client.query("SELECT revision FROM app_settings WHERE setting_key='store' FOR UPDATE")).rows[0];
    const currentRevision = Number(metadata?.revision || 0);
    if (expectedRevision != null && Number(expectedRevision) !== currentRevision)
      throw Object.assign(new Error("State revision conflict."), { code: "STATE_CONFLICT", statusCode: 409 });
    if (requireSinglePair) {
      const exceptions = state.sales.filter((sale) => sale.items?.length !== 1 || Number(sale.items[0]?.qty) !== 1);
      for (let i = 0; i < exceptions.length; i += 250) {
        const ids = exceptions.slice(i, i + 250).map((sale) => String(sale.id));
        const existing = await client.query(`SELECT id FROM sales WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
        if (existing.rows.length !== ids.length)
          throw Object.assign(new Error("New invoices must contain exactly one pair."), { code: "INVALID_STATE", statusCode: 400 });
      }
    }
    const now = new Date();
    await replaceStateRows(client, state, now);
    const revision = currentRevision + 1;
    await client.query("UPDATE app_settings SET setting_value=?,revision=?,updated_at=? WHERE setting_key='store'", [JSON.stringify(state.settings), revision, now]);
    await client.query("INSERT INTO audit_logs(user_id,action,entity_type,details,created_at) VALUES(?,?,?,?,?)", [
      userId || null, "STATE_SYNC", "database",
      JSON.stringify({ counts: Object.fromEntries(STATE_ARRAY_KEYS.map((key) => [key, state[key].length])) }), now,
    ]);
    return { revision, savedAt: now.toISOString() };
  });
}

export async function audit(userId, action, entityType, entityId, details = {}, executor = getPool()) { await query("INSERT INTO audit_logs(user_id,action,entity_type,entity_id,details,created_at) VALUES(?,?,?,?,?,?)", [userId || null, action, entityType || null, entityId == null ? null : String(entityId), JSON.stringify(details), new Date()], executor); }
export async function recordSystemError({ requestId, code, message, context = {} }) { await query("INSERT INTO system_errors(request_id,code,message,context,created_at) VALUES(?,?,?,?,?)", [requestId || null, code || "SERVER_ERROR", String(message || "").slice(0, 2000), JSON.stringify(context), new Date()]); }
export async function importLegacySnapshot(snapshot, options = {}) { const state = normalizeOptionalStateArrays(snapshot.state); const current = await loadState(); if (current.databaseMeta.revision > 0 && !options.force) throw Object.assign(new Error("MySQL already contains store data."), { code: "STATE_CONFLICT", statusCode: 409 }); return saveState(state, null, current.databaseMeta.revision); }

function resolveTool(name) { const candidates = process.platform === "win32" ? [`C:/Program Files/MySQL/MySQL Server 8.0/bin/${name}.exe`, `C:/Progra~1/MySQL/MYSQLS~1.0/bin/${name}.exe`] : [`/usr/bin/${name}`, `/usr/local/bin/${name}`]; const found = candidates.find((candidate) => existsSync(candidate)); if (!found) throw new Error(`${name} is not installed.`); return found; }
function runTool(command, args, extraEnv = {}) { return new Promise((resolveRun, rejectRun) => { const child = spawn(command, args, { windowsHide: true, env: { ...process.env, ...extraEnv }, stdio: ["ignore", "ignore", "pipe"] }); let stderr = ""; child.stderr.on("data", (chunk) => { stderr += chunk.toString(); }); child.on("error", rejectRun); child.on("exit", (code) => code === 0 ? resolveRun() : rejectRun(new Error(stderr.trim() || `${command} failed.`))); }); }
export async function createBackup(prefix = "solekeeper-mysql") { await initializeDatabase(); mkdirSync(BACKUP_DIR, { recursive: true }); const details = connectionParts(); const filename = `${prefix}-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`; const target = resolve(BACKUP_DIR, filename); await runTool(resolveTool("mysqldump"), [`--host=${details.host}`, `--port=${details.port}`, `--user=${details.user}`, "--single-transaction", "--routines", "--triggers", details.database, `--result-file=${target}`], { MYSQL_PWD: details.password }); return { target, filename }; }
export async function createAutomaticBackup(retain = 14) { mkdirSync(BACKUP_DIR, { recursive: true }); const day = new Date().toISOString().slice(0, 10); const existing = readdirSync(BACKUP_DIR).filter((name) => /^automatic-\d{4}-\d{2}-\d{2}.*\.sql$/i.test(name)).sort().reverse(); const current = existing.find((name) => name.startsWith(`automatic-${day}`)); if (current) return { target: resolve(BACKUP_DIR, current), filename: current, created: false }; const backup = await createBackup(`automatic-${day}`); for (const oldBackup of existing.slice(Math.max(0, retain - 1))) rmSync(resolve(BACKUP_DIR, oldBackup)); return { ...backup, created: true }; }
export async function restoreBackup(source) {
  if (!existsSync(source)) throw new Error("Backup file not found.");
  const details = connectionParts();
  await new Promise((resolveRestore, rejectRestore) => {
    const child = spawn(resolveTool("mysql"), [`--host=${details.host}`, `--port=${details.port}`, `--user=${details.user}`, details.database], { windowsHide: true, env: { ...process.env, MYSQL_PWD: details.password }, stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", chunk => { stderr += chunk.toString(); });
    child.on("error", rejectRestore);
    child.on("exit", code => code === 0 ? resolveRestore() : rejectRestore(new Error(stderr.trim() || "MySQL restore failed.")));
    createReadStream(source).pipe(child.stdin);
  });
  return { filename: source };
}
export async function databaseHealth() { await initializeDatabase(); const info = (await query("SELECT DATABASE() AS database_name,CURRENT_USER() AS username,VERSION() AS version,NOW() AS server_time")).rows[0]; const counts = {}; for (const config of Object.values(STATE_CONFIGS)) counts[config.table] = Number((await query(`SELECT COUNT(*) count FROM ${config.table}`)).rows[0].count); return { ...info, counts, engine: DATABASE_ENGINE }; }
export async function resetDatabaseForTests() { await initializeDatabase(); await withTransaction(async (client) => { for (const config of Object.values(STATE_CONFIGS)) await client.query(`DELETE FROM ${config.table}`); for (const table of ["customer_statement_days", "product_images", "sale_items", "sale_payments", "sale_returns", "sale_events", "sessions", "audit_logs", "system_errors", "ai_commands", "users"]) await client.query(`DELETE FROM ${table}`); await client.query("UPDATE app_settings SET setting_value=NULL,revision=0,updated_at=NULL WHERE setting_key='store'"); const now = new Date(); await client.query("INSERT INTO users(username,display_name,role,password_hash,active,must_change_password,created_at,updated_at) VALUES(?,?,?,?,TRUE,TRUE,?,?)", ["admin", "Store owner", "manager", hashPassword("123456"), now, now]); }); }
export async function closeDatabase() { if (!pool) return; const activePool = pool; pool = null; initializedPromise = null; await activePool.end(); }
