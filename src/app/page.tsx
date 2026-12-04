import { listProjects } from "@/server/actions/projects";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { projects, dbConfigured } = await listProjects();
  return <DashboardClient initialProjects={projects} dbConfigured={dbConfigured} />;
}
