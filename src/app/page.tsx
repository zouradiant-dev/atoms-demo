import { listProjects, listPublishedProjects } from "@/server/actions/projects";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [{ projects, dbConfigured }, publishedProjects] = await Promise.all([
    listProjects(),
    listPublishedProjects(24),
  ]);

  return (
    <DashboardClient
      initialProjects={projects}
      publishedProjects={publishedProjects}
      dbConfigured={dbConfigured}
    />
  );
}
