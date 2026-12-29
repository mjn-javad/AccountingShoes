import { appendFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const DATA_DIR = resolve(process.env.HESABYAR_DATA_DIR || "data");
const LOG_DIR = resolve(DATA_DIR, "logs");

export const ERROR_MESSAGES = Object.freeze({
  AUTH_REQUIRED: "نشست شما پایان یافته است؛ دوباره وارد شوید.",
  FORBIDDEN: "حساب شما اجازه انجام این عملیات را ندارد.",
  INVALID_CREDENTIALS: "نام کاربری یا رمز عبور صحیح نیست.",
  TOO_MANY_ATTEMPTS: "تعداد تلاش‌ها زیاد بود؛ ۳۰ ثانیه دیگر دوباره امتحان کنید.",
  INVALID_JSON: "اطلاعات ارسال‌شده قابل خواندن نیست.",
  PAYLOAD_TOO_LARGE: "حجم اطلاعات ارسالی بیشتر از حد مجاز است.",
  INVALID_STATE: "بخشی از اطلاعات برنامه معتبر نیست.",
  INVALID_USER: "اطلاعات کاربر کامل نیست یا رمز عبور کوتاه است.",
  INVALID_USER_UPDATE: "درخواست تغییر وضعیت کاربر معتبر نیست.",
  INVALID_PASSWORD: "رمز فعلی درست نیست یا رمز جدید شرایط لازم را ندارد.",
  USERNAME_EXISTS: "این نام کاربری قبلاً ثبت شده است.",
  USER_NOT_FOUND: "کاربر موردنظر پیدا نشد.",
  CANNOT_DISABLE_SELF: "نمی‌توانید حساب کاربری خودتان را غیرفعال کنید.",
  LAST_MANAGER: "حداقل یک مدیر فعال باید در برنامه باقی بماند.",
  STATE_CONFLICT: "اطلاعات در پنجره دیگری تغییر کرده است. برای جلوگیری از بازنویسی، صفحه را تازه‌سازی کنید.",
  DUPLICATE_RECORD: "رکورد تکراری است؛ بارکد یا شناسه واردشده را بررسی کنید.",
  DATA_RELATION_CONFLICT: "این عملیات با سوابق مرتبط سازگار نیست.",
  INVALID_DATA: "مقدار واردشده با ساختار اطلاعات سازگار نیست.",
  DATABASE_NOT_CONFIGURED: "اتصال MySQL هنوز تنظیم نشده است. ابتدا SETUP-MYSQL.cmd را اجرا کنید.",
  DATABASE_UNAVAILABLE: "ارتباط با MySQL برقرار نشد. سرویس پایگاه‌داده و اتصال را بررسی کنید.",
  DATABASE_BUSY: "پایگاه‌داده مشغول بود؛ چند لحظه دیگر دوباره تلاش کنید.",
  BACKUP_FAILED: "ساخت نسخه پشتیبان انجام نشد.",
  BACKUP_TOOL_MISSING: "ابزار پشتیبان‌گیری MySQL پیدا نشد.",
  REQUEST_TIMEOUT: "پاسخ سرویس طول کشید؛ دوباره تلاش کنید.",
  ORIGIN_NOT_ALLOWED: "مبدأ این درخواست مجاز نیست.",
  NOT_FOUND: "مسیر درخواستی پیدا نشد.",
  SERVER_ERROR: "خطای پیش‌بینی‌نشده‌ای رخ داد. شناسه پیگیری را برای بررسی نگه دارید.",
});

export class AppError extends Error {
  constructor(code, options = {}) {
    super(options.message || ERROR_MESSAGES[code] || ERROR_MESSAGES.SERVER_ERROR, { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.statusCode = options.statusCode || 500;
    this.retryable = Boolean(options.retryable);
    this.details = options.details;
  }
}

export function normalizeError(error) {
  if (error instanceof AppError) return error;
  const code = String(error?.code || "");
  if (["23505", "ER_DUP_ENTRY"].includes(code)) return new AppError("DUPLICATE_RECORD", { statusCode: 409, cause: error });
  if (["23503", "ER_NO_REFERENCED_ROW_2", "ER_ROW_IS_REFERENCED_2"].includes(code)) return new AppError("DATA_RELATION_CONFLICT", { statusCode: 409, cause: error });
  if (["23514", "22P02", "22003", "ER_CHECK_CONSTRAINT_VIOLATED", "ER_TRUNCATED_WRONG_VALUE", "ER_WARN_DATA_OUT_OF_RANGE"].includes(code)) return new AppError("INVALID_DATA", { statusCode: 400, cause: error });
  if (["40001", "40P01", "ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(code)) return new AppError("DATABASE_BUSY", { statusCode: 409, retryable: true, cause: error });
  if (["53300", "53400", "57P03", "ER_CON_COUNT_ERROR", "ER_TOO_MANY_USER_CONNECTIONS"].includes(code)) return new AppError("DATABASE_BUSY", { statusCode: 503, retryable: true, cause: error });
  if (["57P01", "57P02", "ER_ACCESS_DENIED_ERROR", "ER_BAD_DB_ERROR", "ER_NO_SUCH_TABLE", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EPIPE"].includes(code)) {
    return new AppError("DATABASE_UNAVAILABLE", { statusCode: 503, retryable: true, cause: error });
  }
  if (Number(error?.statusCode) >= 400 && Number(error?.statusCode) < 600) {
    return new AppError(error.code || "INVALID_DATA", { statusCode: Number(error.statusCode), message: error.message, cause: error });
  }
  return new AppError("SERVER_ERROR", { statusCode: 500, cause: error });
}

export function publicError(error, requestId) {
  const normalized = normalizeError(error);
  return {
    error: normalized.code,
    message: normalized.message || ERROR_MESSAGES[normalized.code] || ERROR_MESSAGES.SERVER_ERROR,
    requestId,
    retryable: normalized.retryable,
  };
}

function redact(value) {
  return String(value || "")
    .replace(/(mysql|postgres(?:ql)?)?:\/\/([^:/\s]+):([^@\s]+)@/gi, (_match, scheme, user) => `${scheme || "mysql"}://${user}:[REDACTED]@`)
    .replace(/(password|رمز)(\s*[=:]\s*)[^\s,;]+/gi, "$1$2[REDACTED]")
    .slice(0, 12_000);
}

export async function logError(error, context = {}) {
  const normalized = normalizeError(error);
  const cause = error?.cause || normalized.cause || error;
  const entry = {
    time: new Date().toISOString(),
    level: normalized.statusCode >= 500 ? "error" : "warn",
    code: normalized.code,
    message: redact(cause?.message || normalized.message),
    stack: redact(cause?.stack || error?.stack),
    context,
  };
  try {
    await mkdir(LOG_DIR, { recursive: true });
    const day = entry.time.slice(0, 10);
    await appendFile(resolve(LOG_DIR, `hesabyar-${day}.log`), `${JSON.stringify(entry)}\n`, "utf8");
  } catch (logFailure) {
    console.error("Error log write failed:", logFailure?.message || logFailure);
  }
  return normalized;
}
