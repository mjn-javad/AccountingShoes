import { spawn } from "node:child_process";

process.loadEnvFile(process.env.HESABYAR_ENV_FILE || ".env");
let db;
try {
  db = new URL(process.env.HESABYAR_DATABASE_URL || process.env.DATABASE_URL || "");
  if (!["mysql:", "mariadb:"].includes(db.protocol) || db.pathname.length < 2) throw new Error();
} catch {
  console.error("A valid MySQL database connection is required.");
  process.exit(1);
}

const dump = spawn(process.env.BACKUP_DUMP || "mysqldump", [
  "--host", db.hostname || "127.0.0.1",
  "--port", db.port || "3306",
  "--user", decodeURIComponent(db.username),
  "--single-transaction", "--quick", "--hex-blob", "--skip-triggers",
  "--", decodeURIComponent(db.pathname.slice(1)),
  "sales", "sale_items", "sale_payments", "sale_returns", "sale_events",
], {
  env: { ...process.env, MYSQL_PWD: decodeURIComponent(db.password) },
  stdio: ["ignore", "inherit", "inherit"],
});
dump.on("error", () => { console.error("Could not start the database export."); process.exitCode = 1; });
dump.on("exit", (code) => { process.exitCode = code ?? 1; });
