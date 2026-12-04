import {
  pgTable,
  text,
  timestamp,
  integer,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import type { ProjectFiles } from "@/lib/starter-files";

export type ProjectMode = "build" | "plan";

export const projects = pgTable(
  "projects",
  {
    id: text("id").primaryKey(),
    visitorId: text("visitor_id").notNull(),
    title: text("title").notNull(),
    mode: text("mode").$type<ProjectMode>().notNull().default("build"),
    currentVersionId: text("current_version_id"),
    publishedSlug: text("published_slug").unique(),
    publishedVersionId: text("published_version_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("projects_visitor_id_idx").on(table.visitorId)]
);

export const messages = pgTable(
  "messages",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    parts: jsonb("parts").$type<unknown[]>().notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown> | null>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("messages_project_id_idx").on(table.projectId)]
);

export const versions = pgTable(
  "versions",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    title: text("title").notNull(),
    files: jsonb("files").$type<ProjectFiles>().notNull(),
    messageId: text("message_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("versions_project_id_idx").on(table.projectId)]
);

export const usageLimits = pgTable("usage_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type Project = typeof projects.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type Version = typeof versions.$inferSelect;
