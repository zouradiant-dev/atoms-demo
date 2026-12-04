"use server";

import { revalidatePath } from "next/cache";
import { and, asc, desc, eq, isNotNull } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb, isDatabaseConfigured } from "@/server/db";
import {
  messages,
  projects,
  versions,
  type Message,
  type Project,
  type ProjectMode,
  type Version,
} from "@/server/db/schema";
import { getVisitorId } from "@/server/auth/visitor";
import { STARTER_FILES } from "@/lib/starter-files";

export interface ProjectDetail {
  project: Project;
  messages: Message[];
  versions: Version[];
}

export async function createProject(
  prompt: string,
  mode: ProjectMode = "build"
): Promise<{ id: string } | { error: string }> {
  const trimmed = prompt.trim();
  if (!trimmed) {
    return { error: "请输入你想要构建的应用描述" };
  }
  if (!isDatabaseConfigured()) {
    return { error: "数据库尚未配置（请先在 .env.local 设置 DATABASE_URL 并运行 pnpm db:push）" };
  }

  const visitorId = await getVisitorId();
  const db = getDb();
  const projectId = nanoid(12);
  const versionId = nanoid(12);
  const title = trimmed.length > 20 ? `${trimmed.slice(0, 20)}…` : trimmed;
  const now = new Date();

  await db.batch([
    db.insert(projects).values({
      id: projectId,
      visitorId,
      title,
      mode,
      currentVersionId: versionId,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(versions).values({
      id: versionId,
      projectId,
      number: 0,
      title: "初始化模板",
      files: STARTER_FILES,
      messageId: null,
      createdAt: now,
    }),
  ]);

  revalidatePath("/");
  return { id: projectId };
}

export async function listProjects(): Promise<{
  projects: Project[];
  dbConfigured: boolean;
}> {
  if (!isDatabaseConfigured()) {
    return { projects: [], dbConfigured: false };
  }

  try {
    const visitorId = await getVisitorId();
    const db = getDb();
    const rows = await db
      .select()
      .from(projects)
      .where(eq(projects.visitorId, visitorId))
      .orderBy(desc(projects.updatedAt));
    return { projects: rows, dbConfigured: true };
  } catch (err) {
    console.error("[listProjects] query failed:", err);
    return { projects: [], dbConfigured: false };
  }
}

export interface PublishedProjectSummary {
  id: string;
  title: string;
  mode: ProjectMode;
  publishedSlug: string;
  updatedAt: Date;
}

export async function listPublishedProjects(
  limit = 24
): Promise<PublishedProjectSummary[]> {
  if (!isDatabaseConfigured()) return [];

  try {
    const db = getDb();
    const rows = await db
      .select({
        id: projects.id,
        title: projects.title,
        mode: projects.mode,
        publishedSlug: projects.publishedSlug,
        updatedAt: projects.updatedAt,
      })
      .from(projects)
      .where(isNotNull(projects.publishedSlug))
      .orderBy(desc(projects.updatedAt))
      .limit(limit);

    return rows.filter(
      (r): r is PublishedProjectSummary => typeof r.publishedSlug === "string"
    );
  } catch (err) {
    console.error("[listPublishedProjects] query failed:", err);
    return [];
  }
}

export async function getProject(id: string): Promise<ProjectDetail | null> {
  if (!isDatabaseConfigured()) return null;

  const visitorId = await getVisitorId();
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.visitorId, visitorId)))
    .limit(1);

  if (!project) return null;

  const [projectMessages, projectVersions] = await Promise.all([
    db
      .select()
      .from(messages)
      .where(eq(messages.projectId, id))
      .orderBy(asc(messages.createdAt)),
    db
      .select()
      .from(versions)
      .where(eq(versions.projectId, id))
      .orderBy(desc(versions.number)),
  ]);

  return {
    project,
    messages: projectMessages,
    versions: projectVersions,
  };
}

export async function renameProject(
  id: string,
  title: string
): Promise<{ ok: true } | { error: string }> {
  const trimmed = title.trim();
  if (!trimmed) return { error: "项目名称不能为空" };
  if (!isDatabaseConfigured()) return { error: "数据库未配置" };

  const visitorId = await getVisitorId();
  const db = getDb();

  const updated = await db
    .update(projects)
    .set({ title: trimmed.slice(0, 60), updatedAt: new Date() })
    .where(and(eq(projects.id, id), eq(projects.visitorId, visitorId)))
    .returning({ id: projects.id });

  if (updated.length === 0) {
    return { error: "项目不存在或无权操作" };
  }

  revalidatePath("/");
  revalidatePath(`/project/${id}`);
  return { ok: true };
}

export async function deleteProject(
  id: string
): Promise<{ ok: true } | { error: string }> {
  if (!isDatabaseConfigured()) return { error: "数据库未配置" };

  const visitorId = await getVisitorId();
  const db = getDb();

  const deleted = await db
    .delete(projects)
    .where(and(eq(projects.id, id), eq(projects.visitorId, visitorId)))
    .returning({ id: projects.id });

  if (deleted.length === 0) {
    return { error: "项目不存在或无权操作" };
  }

  revalidatePath("/");
  return { ok: true };
}
