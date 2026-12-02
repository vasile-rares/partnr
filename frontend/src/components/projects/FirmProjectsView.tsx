import { NewProjectDialog } from "@/components/projects/NewProjectDialog";
import { ProjectsBrowser, type ProjectsView } from "@/components/projects/ProjectsBrowser";
import { ProjectsEmptyState } from "@/components/projects/ProjectsEmptyState";
import { Page } from "@/components/shell/Page";
import { getClients } from "@/lib/clients/server";
import { displayName } from "@/lib/clients/types";
import { getProjects } from "@/lib/projects/server";
import type { Workspace } from "@/lib/workspaces/types";

type FirmProjectsViewProps = { workspace: Workspace; view: ProjectsView };

/** The Projects page as the firm sees it: every project as a table or a board, and a way to start one. */
export async function FirmProjectsView({ workspace, view }: FirmProjectsViewProps) {
  // Archived ones come too: the list hides them until "Archived" is picked in its status filter.
  const projects = await getProjects(workspace.id, { includeArchived: true });
  // Active clients only: an archived one cannot get a new project.
  const clients = (await getClients(workspace.id)).map((client) => ({ id: client.id, displayName: displayName(client) }));

  return (
    <Page crumbs={[{ label: "Projects" }]}>
      <div className="projects-header mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="projects-title flex items-baseline gap-3">
          <h1 className="font-heading text-3xl font-semibold">Projects</h1>
          {/* The ones the list shows by default; archived projects are a status of their own. */}
          <span title="Projects in total" className="font-heading text-3xl font-semibold text-muted-foreground tabular-nums">
            {projects.filter((project) => project.archivedAtUtc === null).length}
          </span>
        </div>
        <NewProjectDialog workspaceId={workspace.id} clients={clients} />
      </div>

      {projects.length === 0 ? (
        <ProjectsEmptyState title="No projects yet">Start one for a client, and they can follow it in their portal.</ProjectsEmptyState>
      ) : (
        <ProjectsBrowser workspaceId={workspace.id} projects={projects} initialView={view} />
      )}
    </Page>
  );
}
