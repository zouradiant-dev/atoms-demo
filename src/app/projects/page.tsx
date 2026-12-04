import { listProjects } from "@/server/actions/projects";
import { ProjectsView } from "@/components/dashboard/projects-view";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const { projects } = await listProjects();
  return <ProjectsView initialProjects={projects} />;
}
