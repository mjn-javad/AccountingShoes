import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("local production server delivers built browser assets", async () => {
  const manifest = await readFile(resolve(root, "dist/server/__vite_rsc_assets_manifest.js"), "utf8");
  const assetPath = manifest.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/)?.[0];
  assert.ok(assetPath, "client bootstrap asset should be present in the build manifest");

  const publicPort = 31_000 + process.pid % 1_000;
  const child = spawn(process.execPath, [resolve(root, "server/local-web.mjs")], {
    cwd: root,
    env: {
      ...process.env,
      HESABYAR_WEB_PORT: String(publicPort),
      HESABYAR_WEB_INTERNAL_PORT: String(publicPort + 1),
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk.toString(); });
  try {
    await new Promise((resolveReady, rejectReady) => {
      const timeout = setTimeout(() => rejectReady(new Error(`local web server did not start: ${stderr}`)), 8_000);
      child.stdout.on("data", (chunk) => {
        if (!chunk.toString().includes("Hesabyar local web")) return;
        clearTimeout(timeout);
        resolveReady();
      });
      child.once("exit", (code) => {
        clearTimeout(timeout);
        rejectReady(new Error(`local web server exited with ${code}: ${stderr}`));
      });
    });

    const response = await fetch(`http://127.0.0.1:${publicPort}${assetPath}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type") || "", /^text\/javascript\b/i);
    assert.ok((await response.text()).length > 100);
  } finally {
    child.kill();
  }
});
