import pg from "pg";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const { Client } = pg;
const HOST = process.env.HESABYAR_PG_HOST || "127.0.0.1";
const PORT = Number(process.env.HESABYAR_PG_PORT || 5432);
const ADMIN_USER = process.env.HESABYAR_PG_ADMIN || "postgres";
const APP_USER = "hesabyar_app";
const APP_DATABASE = "hesabyar";
const TEST_DATABASE = "hesabyar_test";

function readSecret(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("This setup must be run in an interactive terminal.");
  }
  return new Promise((resolveSecret, rejectSecret) => {
    let value = "";
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    const cleanup = () => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
    };
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003") { cleanup(); rejectSecret(new Error("Setup cancelled.")); return; }
        if (char === "\r" || char === "\n") { cleanup(); process.stdout.write("\n"); resolveSecret(value); return; }
        if (char === "\u0008" || char === "\u007f") { value = value.slice(0, -1); continue; }
        if (char >= " ") value += char;
      }
    };
    process.stdin.on("data", onData);
  });
}

const setEnvValue = (content, key, value) => {
  const line = `${key}=${value}`;
  const matcher = new RegExp(`^${key}=.*$`, "m");
  return matcher.test(content) ? content.replace(matcher, line) : `${content.trim()}${content.trim() ? "\n" : ""}${line}\n`;
};

async function createRoleAndDatabase(admin, appPassword) {
  const quoted = (await admin.query("SELECT quote_literal($1) value", [appPassword])).rows[0].value;
  const roleExists = (await admin.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [APP_USER])).rowCount > 0;
  await admin.query(roleExists ? `ALTER ROLE ${APP_USER} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD ${quoted}` : `CREATE ROLE ${APP_USER} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD ${quoted}`);
  for (const database of [APP_DATABASE, TEST_DATABASE]) {
    const exists = (await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [database])).rowCount > 0;
    if (!exists) await admin.query(`CREATE DATABASE ${database} OWNER ${APP_USER} ENCODING 'UTF8' TEMPLATE template0`);
    await admin.query(`ALTER DATABASE ${database} OWNER TO ${APP_USER}`);
    await admin.query(`GRANT ALL PRIVILEGES ON DATABASE ${database} TO ${APP_USER}`);
  }
}

async function main() {
  console.log("Hesabyar PostgreSQL setup");
  console.log(`Server: ${HOST}:${PORT} | administrator: ${ADMIN_USER}`);
  const adminPassword = await readSecret("PostgreSQL administrator password: ");
  if (!adminPassword) throw new Error("Administrator password is required.");
  const admin = new Client({ host: HOST, port: PORT, user: ADMIN_USER, password: adminPassword, database: "postgres", connectionTimeoutMillis: 7_000 });
  const appPassword = randomBytes(32).toString("base64url");
  try {
    await admin.connect();
    await createRoleAndDatabase(admin, appPassword);
  } finally {
    await admin.end().catch(() => undefined);
  }

  const encodedPassword = encodeURIComponent(appPassword);
  const productionUrl = `postgresql://${APP_USER}:${encodedPassword}@${HOST}:${PORT}/${APP_DATABASE}`;
  const testUrl = `postgresql://${APP_USER}:${encodedPassword}@${HOST}:${PORT}/${TEST_DATABASE}`;
  const envPath = resolve(".env");
  const testEnvPath = resolve(".env.test");
  let envContent = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";
  envContent = setEnvValue(envContent, "DATABASE_URL", productionUrl);
  envContent = setEnvValue(envContent, "HESABYAR_API_HOST", "127.0.0.1");
  envContent = setEnvValue(envContent, "HESABYAR_API_PORT", "4545");
  writeFileSync(envPath, envContent, { encoding: "utf8", mode: 0o600 });
  writeFileSync(testEnvPath, `DATABASE_URL=${testUrl}\nHESABYAR_API_HOST=127.0.0.1\nHESABYAR_API_PORT=4545\n`, { encoding: "utf8", mode: 0o600 });
  process.env.DATABASE_URL = productionUrl;

  const database = await import("./database.mjs");
  await database.initializeDatabase();
  const sqlitePath = resolve(process.env.HESABYAR_DATA_DIR || "data", "hesabyar.sqlite");
  if (existsSync(sqlitePath)) {
    const { migrateFromSqlite } = await import("./migrate-sqlite.mjs");
    const result = await migrateFromSqlite(sqlitePath);
    console.log(result.migrated ? "Existing SQLite information was migrated and verified." : "PostgreSQL already had information; SQLite was not imported again.");
  }
  const health = await database.databaseHealth();
  await database.closeDatabase();
  console.log(`PostgreSQL is ready: ${health.database}`);
  console.log("Setup completed successfully. You can now run START-HESABYAR.cmd.");
}

main().catch((error) => {
  const message = String(error?.message || error).replace(/postgres(?:ql)?:\/\/([^:/\s]+):([^@\s]+)@/gi, "postgresql://$1:[REDACTED]@");
  console.error(`Setup failed: ${message}`);
  process.exitCode = 1;
});

