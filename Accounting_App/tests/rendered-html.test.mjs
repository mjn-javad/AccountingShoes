import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the finished English application shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html[^>]*lang="en"[^>]*dir="ltr"/i);
  assert.match(html, /<title>Solekeeper \| Shoe Store Management<\/title>/i);
  assert.match(html, /Loading…/);
  assert.doesNotMatch(html, /codex-preview|Starter Project|Your site is taking shape/i);
});

test("contains no disposable starter preview artifacts", async () => {
  const [page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(layout, /title:\s*"Solekeeper \| Shoe Store Management"/);
  assert.match(layout, /@fontsource-variable\/vazirmatn/);
  assert.match(page, /Solekeeper/);
  assert.match(page, /Telegram requests/);
  assert.match(page, /Save invoice & notify customer/);
  assert.match(page, /Create reminders/);
  assert.match(page, /deliveredByDriver/);
  assert.match(page, /paymentStatus/);
  assert.doesNotMatch(page, /پایگاه‌داده واقعی PostgreSQL|در حال اتصال به پایگاه‌داده|ذخیره در PostgreSQL|ارتباط با دیتابیس|وضعیت پایگاه داده محلی/);
  assert.doesNotMatch(page, /نام کاربری: admin|رمز عبور: 123456/);
  assert.doesNotMatch(page, /SkeletonPreview|codex-preview/);
  assert.doesNotMatch(layout, /Starter Project|codex-preview|_sites-preview/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  await assert.rejects(access(new URL("../app/_sites-preview", import.meta.url)));
});
