import { closeDatabase, databaseHealth, initializeDatabase } from "./database.mjs";

try {
  await initializeDatabase();
  const health = await databaseHealth();
  console.log(`MySQL database ready: ${health.database}`);
  console.log("Record counts:", health.counts);
} catch (error) {
  console.error(`Database initialization failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closeDatabase().catch(() => undefined);
}
