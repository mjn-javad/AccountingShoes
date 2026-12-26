import { resolve } from "node:path";
import { closeDatabase, restoreBackup } from "./database.mjs";

const sourceArgument = process.argv[2];
if (!sourceArgument) {
  console.error("Usage: npm run db:restore -- path-to-backup.sql");
  process.exit(1);
}

try {
  const source = resolve(sourceArgument);
  const safety = await restoreBackup(source);
  console.log(`MySQL backup restored. Safety copy: ${safety.filename}`);
} catch (error) {
  console.error(`Restore failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase().catch(() => undefined);
}
