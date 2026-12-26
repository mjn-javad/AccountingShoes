// Schema creation is implemented in database-mysql.mjs so the API and bot share
// the same MySQL tables and transaction boundaries.
export const SCHEMA_VERSION = 2;
export const schemaStatements = [];
