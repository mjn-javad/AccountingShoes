import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer, request as proxyRequest } from "node:http";
import { extname, resolve, sep } from "node:path";

const host = "127.0.0.1";
const publicPort = Number(process.env.HESABYAR_WEB_PORT || process.env.PORT || 3000);
const upstreamPort = Number(process.env.HESABYAR_WEB_INTERNAL_PORT || 3001);
const clientRoot = resolve("dist", "client");
const normalizedRoot = `${clientRoot.toLowerCase()}${sep}`;

const contentTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".gif", "image/gif"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpeg", "image/jpeg"],
  [".jpg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
]);

function localFile(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  const target = resolve(clientRoot, `.${decoded}`);
  const normalizedTarget = target.toLowerCase();
  if (!normalizedTarget.startsWith(normalizedRoot)) return null;
  if (!existsSync(target) || !statSync(target).isFile()) return null;
  return target;
}

function serveFile(req, res, target) {
  const stats = statSync(target);
  const hashedAsset = req.url?.startsWith("/assets/");
  res.writeHead(200, {
    "Content-Type": contentTypes.get(extname(target).toLowerCase()) || "application/octet-stream",
    "Content-Length": stats.size,
    "Cache-Control": hashedAsset ? "public, max-age=31536000, immutable" : "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  if (req.method === "HEAD") return res.end();
  createReadStream(target).pipe(res);
}

function forward(req, res) {
  const upstream = proxyRequest({
    hostname: host,
    port: upstreamPort,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `${host}:${publicPort}` },
  }, (upstreamResponse) => {
    res.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
    upstreamResponse.pipe(res);
  });
  upstream.on("error", () => {
    if (!res.headersSent) res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
    res.end("حساب‌یار هنوز آماده نشده است. چند لحظه دیگر صفحه را تازه‌سازی کنید.");
  });
  req.pipe(upstream);
}

if (!existsSync(clientRoot)) {
  console.error("خروجی نهایی رابط پیدا نشد. ابتدا نسخه production را بسازید.");
  process.exit(1);
}

const server = createServer((req, res) => {
  const pathname = String(req.url || "/").split("?")[0];
  const target = (req.method === "GET" || req.method === "HEAD") ? localFile(pathname) : null;
  if (target) return serveFile(req, res, target);
  forward(req, res);
});

server.listen(publicPort, host, () => {
  console.log(`Hesabyar local web: http://${host}:${publicPort}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2_000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
