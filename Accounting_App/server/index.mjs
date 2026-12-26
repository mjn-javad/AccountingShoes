import http from "node:http";
import { createReadStream, statSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import {
  audit,
  closeDatabase,
  createAutomaticBackup,
  createBackup,
  databaseHealth,
  hasStoreData,
  hashPassword,
  initializeDatabase,
  loadState,
  query,
  recordSystemError,
  saveState,
  tokenHash,
  validateState,
  verifyPassword,
  withTransaction,
  DATABASE_ENGINE,
} from "./database.mjs";
import { AppError, logError, normalizeError, publicError } from "./errors.mjs";

export { closeDatabase };

const DEFAULT_PORT = Number(process.env.HESABYAR_API_PORT || 4545);
const HOST = process.env.HESABYAR_API_HOST || "127.0.0.1";
const MAX_BODY_BYTES = 25_000_000;
const SESSION_SECONDS = 12 * 60 * 60;
const PASSWORD_MIN_LENGTH = 8;
const secureCookie = process.env.HESABYAR_SECURE_COOKIE === "1";
const allowedOrigins = new Set([
  ...Array.from({ length: 10 }, (_, index) => [`http://localhost:${3000 + index}`, `http://127.0.0.1:${3000 + index}`]).flat(),
  ...String(process.env.HESABYAR_ALLOWED_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean),
]);
const loginAttempts = new Map();

function json(response, status, data, extraHeaders = {}) {
  if (response.writableEnded) return;
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...extraHeaders });
  response.end(JSON.stringify(data));
}

function readBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    let data = "";
    let settled = false;
    const rejectOnce = (error) => {
      if (settled) return;
      settled = true;
      rejectBody(error);
    };
    request.on("data", (chunk) => {
      if (settled) return;
      data += chunk;
      if (Buffer.byteLength(data) > MAX_BODY_BYTES) rejectOnce(new AppError("PAYLOAD_TOO_LARGE", { statusCode: 413 }));
    });
    request.on("end", () => {
      if (settled) return;
      settled = true;
      try { resolveBody(data ? JSON.parse(data) : {}); }
      catch { rejectBody(new AppError("INVALID_JSON", { statusCode: 400 })); }
    });
    request.on("aborted", () => rejectOnce(new AppError("INVALID_JSON", { statusCode: 400, message: "ارسال درخواست کامل نشد." })));
    request.on("error", rejectOnce);
  });
}

function readCookies(request) {
  const result = {};
  for (const part of String(request.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    try { result[decodeURIComponent(part.slice(0, index).trim())] = decodeURIComponent(part.slice(index + 1)); }
    catch { /* Ignore one malformed cookie. */ }
  }
  return result;
}

function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return `hesabyar_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureCookie ? "; Secure" : ""}`;
}

const mapUser = (row) => row ? ({
  id: Number(row.id),
  username: row.username,
  displayName: row.display_name,
  role: row.role,
  mustChangePassword: Boolean(row.must_change_password),
}) : null;

async function currentUser(request) {
  const token = readCookies(request).hesabyar_session;
  if (!token) return null;
  const result = await query(
    `SELECT u.id,u.username,u.display_name,u.role,u.must_change_password
     FROM sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=$1 AND s.expires_at>NOW() AND u.active=TRUE`,
    [tokenHash(token)],
  );
  return mapUser(result.rows[0]);
}

async function requireUser(request, response, roles) {
  const user = await currentUser(request);
  if (!user) { json(response, 401, { error: "AUTH_REQUIRED", message: "نشست شما پایان یافته است؛ دوباره وارد شوید." }); return null; }
  if (roles && !roles.includes(user.role)) { json(response, 403, { error: "FORBIDDEN", message: "حساب شما اجازه انجام این عملیات را ندارد." }); return null; }
  return user;
}

const normalizeUsername = (value) => String(value || "").trim().toLowerCase();
const validPassword = (value) => String(value || "").length >= PASSWORD_MIN_LENGTH && String(value || "").length <= 128;

function loginBlocked(username) {
  const attempt = loginAttempts.get(username);
  if (!attempt) return false;
  if (attempt.lockedUntil > Date.now()) return true;
  if (attempt.lockedUntil) loginAttempts.delete(username);
  return false;
}

function recordLoginFailure(username) {
  const now = Date.now();
  const previous = loginAttempts.get(username);
  const failures = previous && now - previous.lastAttempt < 10 * 60_000 ? previous.failures + 1 : 1;
  loginAttempts.set(username, { failures, lastAttempt: now, lockedUntil: failures >= 5 ? now + 30_000 : 0 });
}

const mergeTransactions = (current, incoming, allowedParty) => [
  ...current.filter((item) => item.party !== allowedParty),
  ...incoming.filter((item) => item.party === allowedParty),
];

export function createApiServer() {
  const server = http.createServer(async (request, response) => {
    const requestId = randomUUID();
    const origin = request.headers.origin;
    response.setHeader("X-Request-Id", requestId);
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("Cross-Origin-Resource-Policy", "same-site");

    if (origin && !allowedOrigins.has(origin)) return json(response, 403, { error: "ORIGIN_NOT_ALLOWED", message: "مبدأ این درخواست مجاز نیست.", requestId });
    if (origin) {
      response.setHeader("Access-Control-Allow-Origin", origin);
      response.setHeader("Access-Control-Allow-Credentials", "true");
      response.setHeader("Vary", "Origin");
    }
    response.setHeader("Access-Control-Allow-Headers", "Content-Type");
    response.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
    if (request.method === "OPTIONS") { response.writeHead(204); response.end(); return; }

    let userForLog = null;
    try {
      const url = new URL(request.url || "/", "http://localhost");

      if (url.pathname === "/api/health" && request.method === "GET") {
        const health = await databaseHealth();
        return json(response, 200, { ok: true, engine: DATABASE_ENGINE, database: health.database_name, storage: "local-server", time: new Date().toISOString() });
      }

      if (url.pathname === "/api/auth/login" && request.method === "POST") {
        const input = await readBody(request);
        const username = normalizeUsername(input.username);
        if (loginBlocked(username)) return json(response, 429, { error: "TOO_MANY_ATTEMPTS", message: "تعداد تلاش‌ها زیاد بود؛ ۳۰ ثانیه دیگر دوباره امتحان کنید.", requestId });
        const row = (await query("SELECT * FROM users WHERE username=$1 AND active=TRUE", [username])).rows[0];
        if (!row || !verifyPassword(String(input.password || ""), row.password_hash)) {
          recordLoginFailure(username);
          await audit(row?.id || null, "LOGIN_FAILED", "user", row?.id, { username });
          return json(response, 401, { error: "INVALID_CREDENTIALS", message: "نام کاربری یا رمز عبور صحیح نیست.", requestId });
        }
        loginAttempts.delete(username);
        const token = randomBytes(32).toString("hex");
        const now = new Date();
        const expires = new Date(now.getTime() + SESSION_SECONDS * 1000);
        await query("INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES($1,$2,$3,$4)", [tokenHash(token), row.id, expires, now]);
        await audit(row.id, "LOGIN", "user", row.id);
        return json(response, 200, { user: mapUser(row) }, { "Set-Cookie": sessionCookie(token) });
      }

      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        const user = await requireUser(request, response);
        if (user) return json(response, 200, { user });
        return;
      }

      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        const token = readCookies(request).hesabyar_session;
        if (token) await query("DELETE FROM sessions WHERE token_hash=$1", [tokenHash(token)]);
        return json(response, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
      }

      if (url.pathname === "/api/state" && request.method === "GET") {
        const user = await requireUser(request, response);
        if (!user) return;
        userForLog = user;
        const state = await loadState();
        return json(response, 200, { state, empty: !hasStoreData(state), revision: Number(state.databaseMeta?.revision || 0), user });
      }

      if (url.pathname === "/api/state" && request.method === "PUT") {
        const user = await requireUser(request, response);
        if (!user) return;
        userForLog = user;
        const input = await readBody(request);
        if (!Number.isInteger(Number(input.expectedRevision)) || Number(input.expectedRevision) < 0) throw new AppError("INVALID_STATE", { statusCode: 400, message: "شماره بازبینی اطلاعات ارسال نشده است." });
        const validation = validateState(input.state);
        if (!validation.ok) throw new AppError("INVALID_STATE", { statusCode: 400, message: validation.error });
        let next = input.state;
        if (user.role !== "manager") {
          const current = await loadState();
          if (user.role === "cashier") {
            next = { ...current, settings: current.settings || input.state.settings, products: input.state.products, customers: input.state.customers, sales: input.state.sales, heldSales: input.state.heldSales, cashCloses: input.state.cashCloses, transactions: mergeTransactions(current.transactions, input.state.transactions, "customer") };
          } else {
            next = { ...current, settings: current.settings || input.state.settings, products: input.state.products, suppliers: input.state.suppliers, purchaseInvoices: input.state.purchaseInvoices, stockBatches: input.state.stockBatches, stockMovements: input.state.stockMovements, stockAudits: input.state.stockAudits, purchases: input.state.purchases, transactions: mergeTransactions(current.transactions, input.state.transactions, "supplier") };
          }
        }
        const saved = await saveState(next, user.id, input.expectedRevision);
        return json(response, 200, { ok: true, ...saved });
      }

      if (url.pathname === "/api/users" && request.method === "GET") {
        const user = await requireUser(request, response, ["manager"]);
        if (!user) return;
        userForLog = user;
        const users = (await query(`SELECT id,username,display_name "displayName",role,active,must_change_password "mustChangePassword",created_at "createdAt" FROM users ORDER BY id`)).rows.map((item) => ({ ...item, id: Number(item.id), active: Boolean(item.active), mustChangePassword: Boolean(item.mustChangePassword) }));
        return json(response, 200, { users });
      }

      if (url.pathname === "/api/users" && request.method === "POST") {
        const user = await requireUser(request, response, ["manager"]);
        if (!user) return;
        userForLog = user;
        const input = await readBody(request);
        const username = normalizeUsername(input.username);
        const role = ["manager", "cashier", "warehouse"].includes(input.role) ? input.role : "cashier";
        if (!username || !String(input.displayName || "").trim() || !validPassword(input.password)) throw new AppError("INVALID_USER", { statusCode: 400 });
        try {
          const now = new Date().toISOString();
          await query(
            "INSERT INTO users(username,display_name,role,password_hash,active,must_change_password,created_at,updated_at) VALUES($1,$2,$3,$4,TRUE,TRUE,$5,$5)",
            [username, String(input.displayName).trim(), role, hashPassword(String(input.password)), now],
          );
          const created = (await query("SELECT id FROM users WHERE username=$1", [username])).rows[0];
          await audit(user.id, "USER_CREATE", "user", created.id, { username, role });
          return json(response, 201, { ok: true, id: Number(created.id) });
        } catch (error) {
          if (["23505", "ER_DUP_ENTRY"].includes(String(error?.code))) throw new AppError("USERNAME_EXISTS", { statusCode: 409, cause: error });
          throw error;
        }
      }

      const userMatch = url.pathname.match(/^\/api\/users\/(\d+)$/);
      if (userMatch && request.method === "PUT") {
        const user = await requireUser(request, response, ["manager"]);
        if (!user) return;
        userForLog = user;
        const targetId = Number(userMatch[1]);
        const input = await readBody(request);
        if (typeof input.active !== "boolean") throw new AppError("INVALID_USER_UPDATE", { statusCode: 400 });
        await withTransaction(async (client) => {
          const target = (await client.query("SELECT id,username,role,active FROM users WHERE id=$1 FOR UPDATE", [targetId])).rows[0];
          if (!target) throw new AppError("USER_NOT_FOUND", { statusCode: 404 });
          if (targetId === user.id && !input.active) throw new AppError("CANNOT_DISABLE_SELF", { statusCode: 400 });
          if (target.role === "manager" && !input.active) {
            await client.query("SELECT id FROM users WHERE role='manager' FOR UPDATE");
            const activeManagers = Number((await client.query("SELECT COUNT(*)::int count FROM users WHERE role='manager' AND active=TRUE")).rows[0].count);
            if (activeManagers <= 1) throw new AppError("LAST_MANAGER", { statusCode: 400 });
          }
          await client.query("UPDATE users SET active=$1,updated_at=NOW() WHERE id=$2", [input.active, targetId]);
          if (!input.active) await client.query("DELETE FROM sessions WHERE user_id=$1", [targetId]);
          await audit(user.id, input.active ? "USER_ENABLE" : "USER_DISABLE", "user", targetId, { username: target.username }, client);
        });
        return json(response, 200, { ok: true });
      }

      if (url.pathname === "/api/auth/password" && request.method === "POST") {
        const user = await requireUser(request, response);
        if (!user) return;
        userForLog = user;
        const input = await readBody(request);
        const row = (await query("SELECT password_hash FROM users WHERE id=$1", [user.id])).rows[0];
        if (!row || !verifyPassword(String(input.currentPassword || ""), row.password_hash) || !validPassword(input.newPassword)) throw new AppError("INVALID_PASSWORD", { statusCode: 400 });
        const currentToken = readCookies(request).hesabyar_session;
        await withTransaction(async (client) => {
          await client.query("UPDATE users SET password_hash=$1,must_change_password=FALSE,updated_at=NOW() WHERE id=$2", [hashPassword(String(input.newPassword)), user.id]);
          if (currentToken) await client.query("DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2", [user.id, tokenHash(currentToken)]);
          else await client.query("DELETE FROM sessions WHERE user_id=$1", [user.id]);
          await audit(user.id, "PASSWORD_CHANGE", "user", user.id, {}, client);
        });
        return json(response, 200, { ok: true });
      }

      if (url.pathname === "/api/audit" && request.method === "GET") {
        const user = await requireUser(request, response, ["manager"]);
        if (!user) return;
        userForLog = user;
        const logs = (await query("SELECT a.*,u.display_name user_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 250")).rows;
        return json(response, 200, { logs });
      }

      if (url.pathname === "/api/backup" && request.method === "GET") {
        const user = await requireUser(request, response, ["manager"]);
        if (!user) return;
        userForLog = user;
        const backup = await createBackup();
        await audit(user.id, "BACKUP_CREATE", "database", null, { filename: backup.filename });
        response.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${backup.filename}"`, "Content-Length": statSync(backup.target).size, "Cache-Control": "no-store" });
        createReadStream(backup.target).pipe(response);
        return;
      }

      return json(response, 404, { error: "NOT_FOUND", message: "مسیر درخواستی پیدا نشد.", requestId });
    } catch (error) {
      const normalized = normalizeError(error);
      await logError(error, { requestId, method: request.method, path: request.url, userId: userForLog?.id || null });
      if (normalized.statusCode >= 500) {
        await recordSystemError({ requestId, code: normalized.code, message: error?.message || normalized.message, context: { method: request.method, path: request.url } }).catch(() => undefined);
      }
      return json(response, normalized.statusCode, publicError(error, requestId));
    }
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  server.on("clientError", (_error, socket) => { if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\n\r\n"); });
  return server;
}

export async function startApiServer(port = DEFAULT_PORT) {
  await initializeDatabase();
  const server = createApiServer();
  await new Promise((resolveStart, rejectStart) => {
    server.once("error", rejectStart);
    server.listen(port, HOST, () => { server.off("error", rejectStart); resolveStart(); });
  });
  const address = server.address();
  const activePort = typeof address === "object" && address ? address.port : port;
  console.log(`Solekeeper API (MySQL): http://${HOST}:${activePort}`);
  return server;
}

async function main() {
  await initializeDatabase();
  try {
    const backup = await createAutomaticBackup();
    if (backup.created) console.log(`Automatic MySQL backup: ${backup.filename}`);
  } catch (error) {
    await logError(error, { source: "automatic-backup" });
    console.error("هشدار: پشتیبان خودکار ساخته نشد؛ برنامه همچنان اجرا می‌شود.");
  }
  const server = await startApiServer();
  let stopping = false;
  const shutdown = async (exitCode = 0) => {
    if (stopping) return;
    stopping = true;
    const force = setTimeout(() => process.exit(exitCode || 1), 5_000);
    force.unref();
    await new Promise((resolveClose) => server.close(resolveClose));
    await closeDatabase();
    clearTimeout(force);
    process.exit(exitCode);
  };
  server.on("error", async (error) => { await logError(error, { source: "api-server" }); await shutdown(1); });
  process.on("SIGINT", () => void shutdown(0));
  process.on("SIGTERM", () => void shutdown(0));
  process.on("unhandledRejection", (error) => void logError(error, { source: "unhandled-rejection" }));
  process.on("uncaughtException", async (error) => { await logError(error, { source: "uncaught-exception" }); await shutdown(1); });
}

const isMain = process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  main().catch(async (error) => {
    const normalized = await logError(error, { source: "startup" });
    console.error(normalized.message);
    await closeDatabase().catch(() => undefined);
    process.exit(1);
  });
}
