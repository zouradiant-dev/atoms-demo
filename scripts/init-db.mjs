import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  console.error("缺少 DATABASE_URL 环境变量");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

const statements = [
  `CREATE TABLE IF NOT EXISTS "projects" (
    "id" text PRIMARY KEY NOT NULL,
    "visitor_id" text NOT NULL,
    "title" text NOT NULL,
    "mode" text DEFAULT 'build' NOT NULL,
    "current_version_id" text,
    "published_slug" text UNIQUE,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS "projects_visitor_id_idx" ON "projects" ("visitor_id");`,
  `CREATE TABLE IF NOT EXISTS "messages" (
    "id" text PRIMARY KEY NOT NULL,
    "project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
    "role" text NOT NULL,
    "parts" jsonb NOT NULL,
    "metadata" jsonb,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS "messages_project_id_idx" ON "messages" ("project_id");`,
  `CREATE TABLE IF NOT EXISTS "versions" (
    "id" text PRIMARY KEY NOT NULL,
    "project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
    "number" integer NOT NULL,
    "title" text NOT NULL,
    "files" jsonb NOT NULL,
    "message_id" text,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
  );`,
  `CREATE INDEX IF NOT EXISTS "versions_project_id_idx" ON "versions" ("project_id");`,
  `ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "published_version_id" text;`,
  `CREATE TABLE IF NOT EXISTS "usage_limits" (
    "key" text PRIMARY KEY NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  );`,
];

for (const stmt of statements) {
  await sql.query(stmt);
}

const tables = await sql.query(
  `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;`
);
console.log("数据库表初始化完成:", tables.map((r) => r.table_name).join(", "));
