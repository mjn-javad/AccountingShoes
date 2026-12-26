import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import {
  STATE_CONFIGS,
  closeDatabase,
  hasStoreData,
  importLegacySnapshot,
  initializeDatabase,
  loadState,
} from "./database.mjs";

const parseJson = (value, fallback = {}) => {
  try { return value == null ? fallback : JSON.parse(value); }
  catch { return fallback; }
};

export function readLegacySnapshot(source = resolve(process.env.HESABYAR_DATA_DIR || "data", "hesabyar.sqlite")) {
  if (!existsSync(source)) throw new Error(`SQLite source not found: ${source}`);
  const legacy = new DatabaseSync(source, { readOnly: true });
  try {
    const integrity = legacy.prepare("PRAGMA quick_check(1)").get();
    if (integrity?.quick_check !== "ok") throw new Error(`SQLite integrity check failed: ${integrity?.quick_check || "unknown"}`);
    const foreignKeys = legacy.prepare("PRAGMA foreign_key_check").all();
    if (foreignKeys.length) throw new Error(`SQLite contains ${foreignKeys.length} foreign-key error(s).`);

    const state = {};
    for (const [key, config] of Object.entries(STATE_CONFIGS)) {
      state[key] = legacy.prepare(`SELECT payload FROM ${config.table} ORDER BY rowid ASC`).all().map((row) => parseJson(row.payload, null)).filter(Boolean);
    }
    state.products = state.products.map((item) => ({ buyPrice: 0, sellPrice: 0, stock: 0, minStock: 0, ...item }));
    state.sales = state.sales.map((sale) => ({ ...sale, total: Number(sale.total || 0), items: Array.isArray(sale.items) ? sale.items.map((item) => ({ qty: 0, price: 0, ...item })) : [] }));
    const settings = legacy.prepare("SELECT value FROM app_settings WHERE key='store'").get();
    state.settings = parseJson(settings?.value, { storeName: "فروشگاه من", owner: "مدیر فروشگاه", phone: "", address: "", invoiceFooter: "از خرید شما سپاسگزاریم" });

    const users = legacy.prepare("SELECT id,username,display_name,role,password_hash,active,must_change_password,created_at,updated_at FROM users ORDER BY id").all();
    const auditLogs = legacy.prepare("SELECT id,user_id,action,entity_type,entity_id,details,created_at FROM audit_logs ORDER BY id").all().map((item) => ({ ...item, details: parseJson(item.details, {}) }));
    return {
      source,
      state,
      users,
      auditLogs,
      counts: Object.fromEntries(Object.keys(STATE_CONFIGS).map((key) => [key, state[key].length])),
    };
  } finally {
    legacy.close();
  }
}

export async function migrateFromSqlite(source, options = {}) {
  await initializeDatabase();
  const current = await loadState();
  if (hasStoreData(current) && !options.force) return { migrated: false, reason: "destination-not-empty", counts: {} };
  const snapshot = readLegacySnapshot(source);
  await importLegacySnapshot(snapshot, options);
  const migrated = await loadState();
  for (const [key, count] of Object.entries(snapshot.counts)) {
    if (migrated[key].length !== count) throw new Error(`Migration verification failed for ${key}: expected ${count}, received ${migrated[key].length}.`);
  }
  return { migrated: true, counts: snapshot.counts };
}

const isMain = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const source = resolve(process.argv[2] || process.env.HESABYAR_DATA_DIR || "data", process.argv[2] ? "" : "hesabyar.sqlite");
  migrateFromSqlite(source, { force: process.argv.includes("--force") })
    .then((result) => console.log(result.migrated ? "SQLite data migrated and verified in PostgreSQL." : "PostgreSQL already contains data; migration was not repeated."))
    .catch((error) => { console.error(`Migration failed: ${error.message}`); process.exitCode = 1; })
    .finally(() => closeDatabase());
}

