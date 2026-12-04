"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb, isDatabaseConfigured } from "@/server/db";
import { projects, versions, type Version } from "@/server/db/schema";
import { getVisitorId } from "@/server/auth/visitor";

export async function listVersions(projectId: string): Promise<{
  versions: Version[];
  currentVersionId: string | null;
  projectTitle: string | null;
}> {
  if (!isDatabaseConfigured()) {
    return { versions: [], currentVersionId: null, projectTitle: null };
  }

  const visitorId = await getVisitorId();
  const db = getDb();

  const [project] = await db
    .select({
      id: projects.id,
      currentVersionId: projects.currentVersionId,
      title: projects.title,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)))
    .limit(1);

  if (!project) {
    return { versions: [], currentVersionId: null, projectTitle: null };
  }

  const rows = await db
    .select()
    .from(versions)
    .where(eq(versions.projectId, projectId))
    .orderBy(desc(versions.number));

  return {
    versions: rows,
    currentVersionId: project.currentVersionId,
    projectTitle: project.title,
  };
}

export async function restoreVersion(
  projectId: string,
  versionId: string
): Promise<
  | { version: Version; versions: Version[]; currentVersionId: string }
  | { error: string }
> {
  if (!isDatabaseConfigured()) {
    return { error: "数据库未配置" };
  }

  const visitorId = await getVisitorId();
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)))
    .limit(1);

  if (!project) {
    return { error: "项目不存在或无权操作" };
  }

  const [target] = await db
    .select()
    .from(versions)
    .where(and(eq(versions.id, versionId), eq(versions.projectId, projectId)))
    .limit(1);

  if (!target) {
    return { error: "目标版本不存在" };
  }

  const existing = await db
    .select()
    .from(versions)
    .where(eq(versions.projectId, projectId))
    .orderBy(desc(versions.number));

  const maxNumber = existing[0]?.number ?? 0;
  const newVersionId = nanoid(12);
  const now = new Date();

  const newVersion: Version = {
    id: newVersionId,
    projectId,
    number: maxNumber + 1,
    title: `恢复到 v${target.number}`,
    files: { ...target.files },
    messageId: null,
    createdAt: now,
  };

  await db.batch([
    db.insert(versions).values(newVersion),
    db
      .update(projects)
      .set({
        currentVersionId: newVersionId,
        updatedAt: now,
      })
      .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId))),
  ]);

  revalidatePath(`/project/${projectId}`);
  revalidatePath("/");

  return {
    version: newVersion,
    versions: [newVersion, ...existing],
    currentVersionId: newVersionId,
  };
}
