import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/server/db";
import { projects, versions } from "@/server/db/schema";
import { PublicAppRunner } from "@/components/public/public-app-runner";

export const dynamic = "force-dynamic";

interface PublicPageProps {
  params: Promise<{ slug: string }>;
}

async function getPublishedProject(slug: string) {
  if (!isDatabaseConfigured()) return null;
  const db = getDb();

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.publishedSlug, slug))
    .limit(1);

  if (!project) return null;

  const targetVersionId = project.publishedVersionId ?? project.currentVersionId;
  if (!targetVersionId) return null;

  const [ver] = await db
    .select()
    .from(versions)
    .where(and(eq(versions.id, targetVersionId), eq(versions.projectId, project.id)))
    .limit(1);

  if (!ver) return null;

  return { project, files: ver.files };
}

export async function generateMetadata({
  params,
}: PublicPageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getPublishedProject(slug);
  if (!data) {
    return { title: "应用不存在 — Atoms Demo" };
  }
  return {
    title: `${data.project.title} — Built with Atoms Demo`,
    description: `使用 Atoms Demo AI 智能体生成的应用：${data.project.title}`,
  };
}

export default async function PublicAppPage({ params }: PublicPageProps) {
  const { slug } = await params;
  const data = await getPublishedProject(slug);

  if (!data) {
    notFound();
  }

  return <PublicAppRunner title={data.project.title} files={data.files} />;
}
