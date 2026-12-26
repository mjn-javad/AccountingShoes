import { rmSync } from "node:fs";
import { resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";

const projectRoot = process.cwd();
const outputDirectory = resolve(projectRoot, ".test-dist");
const expectedPrefix = `${resolve(projectRoot)}${sep}`;

if (!outputDirectory.startsWith(expectedPrefix)) {
  throw new Error("Unsafe test output path");
}

function clean() {
  rmSync(outputDirectory, { recursive: true, force: true });
}

clean();

try {
  const compiler = resolve(
    projectRoot,
    "node_modules",
    "typescript",
    "bin",
    "tsc",
  );
  const compileResult = spawnSync(
    process.execPath,
    [compiler, "-p", "tsconfig.test.json"],
    { cwd: projectRoot, stdio: "inherit" },
  );

  if (compileResult.status !== 0) {
    process.exitCode = compileResult.status ?? 1;
  } else {
    const testFile = resolve(
      outputDirectory,
      "store",
      "store.test.js",
    );
    const testResult = spawnSync(process.execPath, ["--test", testFile], {
      cwd: projectRoot,
      stdio: "inherit",
    });
    process.exitCode = testResult.status ?? 1;
  }
} finally {
  clean();
}
