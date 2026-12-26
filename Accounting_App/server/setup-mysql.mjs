import mysql from "mysql2/promise";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const rl = readline.createInterface({ input, output });
const rootPassword = process.env.MYSQL_ROOT_PASSWORD ?? await rl.question("MySQL root password (leave empty if none): ");
rl.close();
const host = process.env.MYSQL_HOST || "127.0.0.1";
const rootUser = process.env.MYSQL_ROOT_USER || "root";
const database = process.env.MYSQL_DATABASE || "solekeeper";
const testDatabase = process.env.MYSQL_TEST_DATABASE || `${database}_test`;
const appUser = process.env.MYSQL_APP_USER || "solekeeper_app";
const appPassword = process.env.MYSQL_APP_PASSWORD || randomBytes(24).toString("base64url");
const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

const connection = await mysql.createConnection({ host, port: Number(process.env.MYSQL_PORT || 3306), user: rootUser, password: rootPassword, multipleStatements: true, allowPublicKeyRetrieval: host === "127.0.0.1" || host === "localhost" });
try {
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE DATABASE IF NOT EXISTS \`${testDatabase}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER IF NOT EXISTS ${quote(appUser)}@'127.0.0.1' IDENTIFIED BY ${quote(appPassword)}; CREATE USER IF NOT EXISTS ${quote(appUser)}@'localhost' IDENTIFIED BY ${quote(appPassword)}; ALTER USER ${quote(appUser)}@'127.0.0.1' IDENTIFIED BY ${quote(appPassword)}; ALTER USER ${quote(appUser)}@'localhost' IDENTIFIED BY ${quote(appPassword)}; GRANT ALL PRIVILEGES ON \`${database}\`.* TO ${quote(appUser)}@'127.0.0.1'; GRANT ALL PRIVILEGES ON \`${database}\`.* TO ${quote(appUser)}@'localhost'; GRANT ALL PRIVILEGES ON \`${testDatabase}\`.* TO ${quote(appUser)}@'127.0.0.1'; GRANT ALL PRIVILEGES ON \`${testDatabase}\`.* TO ${quote(appUser)}@'localhost'; FLUSH PRIVILEGES;`);
} finally { await connection.end(); }

const appUrl = `mysql://${encodeURIComponent(appUser)}:${encodeURIComponent(appPassword)}@${host}:${Number(process.env.MYSQL_PORT || 3306)}/${database}`;
const testUrl = `mysql://${encodeURIComponent(appUser)}:${encodeURIComponent(appPassword)}@${host}:${Number(process.env.MYSQL_PORT || 3306)}/${testDatabase}`;
for (const file of [resolve(".env"), resolve(".env.test"), resolve("../ShairutBot/.env")]) {
  try {
    let content = readFileSync(file, "utf8");
    if (file.endsWith("Accounting_App\\.env") || file.endsWith("Accounting_App/.env")) content = content.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${appUrl}`);
    else if (file.endsWith("Accounting_App\\.env.test") || file.endsWith("Accounting_App/.env.test")) content = content.replace(/^DATABASE_URL=.*$/m, `DATABASE_URL=${testUrl}`);
    else if (/^MYSQL_DATABASE_URL=/m.test(content)) content = content.replace(/^MYSQL_DATABASE_URL=.*$/m, `MYSQL_DATABASE_URL=${appUrl}`);
    else content += `\nMYSQL_DATABASE_URL=${appUrl}\n`;
    writeFileSync(file, content);
  } catch (error) { console.warn(`Could not update ${file}: ${error.message}`); }
}
console.log(`MySQL database ready: ${database}`);
console.log(`MySQL test database ready: ${testDatabase}`);
console.log(`Application user ready: ${appUser}`);
