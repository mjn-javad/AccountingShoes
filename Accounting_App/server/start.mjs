import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const mode = process.argv[2] === "prod" ? "prod" : "dev",
  children = [];
const internalWebPort = String(process.env.HESABYAR_WEB_INTERNAL_PORT || 3001);
let stopping = false;

const stop = (exitCode = 0) => {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
  process.exitCode = exitCode;
};

const launch = (cmd, args) => {
  const c = spawn(cmd, args, {
    stdio: "inherit",
    env: { ...process.env, NODE_NO_WARNINGS: "1" },
    shell: false,
  });
  children.push(c);
  c.on("error", (error) => {
    console.error(`Could not start ${cmd}: ${error.message}`);
    stop(1);
  });
  c.on("exit", (code) => {
    if (!stopping) stop(code || 1);
  });
};
launch(process.execPath, [
  fileURLToPath(new URL("./index.mjs", import.meta.url)),
]);
const vinextCli = resolve("node_modules", "vinext", "dist", "cli.js");
launch(process.execPath, [
  vinextCli,
  mode === "prod" ? "start" : "dev",
  "--hostname",
  "127.0.0.1",
  ...(mode === "prod" ? ["--port", internalWebPort] : []),
]);
if (mode === "prod") {
  launch(process.execPath, [
    fileURLToPath(new URL("./local-web.mjs", import.meta.url)),
  ]);
}
process.on("SIGINT", () => {
  stop(0);
});
process.on("SIGTERM", () => {
  stop(0);
});
