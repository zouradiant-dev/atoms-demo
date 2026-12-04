import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

type DbInstance = NeonHttpDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __atomsDb?: DbInstance;
};

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function getDb(): DbInstance {
  if (!isDatabaseConfigured()) {
    throw new Error("DATABASE_URL 未配置，请在 .env 中设置 Neon Postgres 连接字符串。");
  }

  if (!globalForDb.__atomsDb) {
    const sql = neon(process.env.DATABASE_URL!);
    globalForDb.__atomsDb = drizzle(sql, { schema });
  }

  return globalForDb.__atomsDb;
}
