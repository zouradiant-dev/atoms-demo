"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { customAlphabet } from "nanoid";
import { getDb, isDatabaseConfigured } from "@/server/db";
import { projects } from "@/server/db/schema";
import { getVisitorId } from "@/server/auth/visitor";

const generateSlug = customAlphabet("abcdefghjkmnpqrstuvwxyz23456789", 8);

export async function publishProject(
  projectId: string
): Promise<{ slug: string; publishedVersionId: string | null } | { error: string }> {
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

  const slug = project.publishedSlug ?? generateSlug();
  const publishedVersionId = project.currentVersionId;

  await db
    .update(projects)
    .set({
      publishedSlug: slug,
      publishedVersionId,
      updatedAt: new Date(),
    })
    .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)));

  revalidatePath(`/project/${projectId}`);
  revalidatePath(`/p/${slug}`);
  return { slug, publishedVersionId };
}

export async function unpublishProject(
  projectId: string
): Promise<{ ok: true } | { error: string }> {
  if (!isDatabaseConfigured()) {
    return { error: "数据库未配置" };
  }

  const visitorId = await getVisitorId();
  const db = getDb();

  const [project] = await db
    .select({ id: projects.id, publishedSlug: projects.publishedSlug })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)))
    .limit(1);

  if (!project) {
    return { error: "项目不存在或无权操作" };
  }

  await db
    .update(projects)
    .set({
      publishedSlug: null,
      publishedVersionId: null,
      updatedAt: new Date(),
    })
    .where(and(eq(projects.id, projectId), eq(projects.visitorId, visitorId)));

  revalidatePath(`/project/${projectId}`);
  if (project.publishedSlug) {
    revalidatePath(`/p/${project.publishedSlug}`);
  }
  return { ok: true };
}
