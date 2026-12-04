import { notFound } from "next/navigation";
import type { UIMessage } from "ai";
import { getProject } from "@/server/actions/projects";
import { STARTER_FILES } from "@/lib/starter-files";
import { WorkspaceClient } from "@/components/workspace/workspace-client";

export const dynamic = "force-dynamic";

interface ProjectPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string }>;
}

export default async function ProjectPage({
  params,
  searchParams,
}: ProjectPageProps) {
  const { id } = await params;
  const { q } = await searchParams;
  const detail = await getProject(id);

  if (!detail) {
    notFound();
  }

  const currentVersion =
    detail.versions.find((v) => v.id === detail.project.currentVersionId) ??
    detail.versions[0];

  const initialFiles = currentVersion?.files ?? STARTER_FILES;

  const initialMessages: UIMessage[] = detail.messages.map((m) => ({
    id: m.id,
    role: m.role as UIMessage["role"],
    parts: m.parts as UIMessage["parts"],
    metadata: m.metadata ?? undefined,
  }));

  return (
    <WorkspaceClient
      project={detail.project}
      initialMessages={initialMessages}
      initialVersions={detail.versions}
      initialFiles={initialFiles}
      initialPrompt={q}
    />
  );
}
