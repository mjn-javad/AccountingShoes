import { existsSync, readdirSync } from "node:fs";
import { BACKUP_DIR, closeDatabase, databaseHealth, initializeDatabase, query } from "./database.mjs";

const [major, minor] = process.versions.node.split(".").map(Number);
const nodeSupported = major > 22 || (major === 22 && minor >= 13);
let healthy = nodeSupported;

console.log(`Node.js: ${process.versions.node} ${nodeSupported ? "✓" : "✗ (حداقل 22.13 لازم است)"}`);
try {
  await initializeDatabase();
  const status = await databaseHealth();
  const defaultPasswords = Number((await query("SELECT COUNT(*) count FROM users WHERE active=TRUE AND must_change_password=TRUE")).rows[0].count);
  const recentErrors = Number((await query("SELECT COUNT(*) count FROM system_errors WHERE created_at > NOW() - INTERVAL 1 DAY")).rows[0].count);
  const backups = existsSync(BACKUP_DIR) ? readdirSync(BACKUP_DIR).filter((name) => name.endsWith(".sql")).length : 0;
  console.log(`MySQL: ${status.database_name} ✓`);
  console.log(`Connection user: ${status.username}`);
  console.log(`MySQL backups available: ${backups}`);
  console.log(`System errors in last 24 hours: ${recentErrors}`);
  console.log("Record counts:", status.counts);
  if (defaultPasswords > 0) console.warn(`هشدار: ${defaultPasswords} کاربر فعال هنوز باید رمز اولیه خود را تغییر دهد.`);
  
} catch (error) {
  healthy = false;
  console.error(`MySQL health check failed: ${error.message}`);
} finally {
  await closeDatabase().catch(() => undefined);
}

if (!healthy) process.exitCode = 1;
else console.log("Solekeeper local readiness check passed.");
