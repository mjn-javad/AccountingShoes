import "dotenv/config";

import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.MYSQL_DATABASE_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is missing");
const parsed = new URL(connectionString);
const adapter = new PrismaMariaDb({
  host: parsed.hostname || "127.0.0.1",
  port: Number(parsed.port || 3306),
  user: decodeURIComponent(parsed.username || "root"),
  password: decodeURIComponent(parsed.password || ""),
  database: decodeURIComponent(parsed.pathname.replace(/^\//, "") || "solekeeper"),
  connectionLimit: 10,
});

export const prisma = new PrismaClient({ adapter });
