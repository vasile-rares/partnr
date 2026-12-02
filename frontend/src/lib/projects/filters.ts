import type { Project, ProjectStatus } from "@/lib/projects/types";

/** "archived" is a state of its own in the list: archived projects are hidden unless this is picked. */
export type StatusFilter = "all" | ProjectStatus | "archived";

export type ProjectFilters = {
  text: string;
  status: StatusFilter;
  /** A client's id, or "all". */
  clientId: string;
};

export const noFilters: ProjectFilters = { text: "", status: "all", clientId: "all" };

export const isFiltering = ({ text, status, clientId }: ProjectFilters): boolean => text.trim() !== "" || status !== "all" || clientId !== "all";

export function matchesFilters(project: Project, { text, status, clientId }: ProjectFilters): boolean {
  const archived = project.archivedAtUtc !== null;
  if (status === "archived" ? !archived : archived || (status !== "all" && project.status !== status)) {
    return false;
  }
  if (clientId !== "all" && project.client.id !== clientId) {
    return false;
  }

  const needle = text.trim().toLowerCase();
  return needle === "" || project.name.toLowerCase().includes(needle) || project.client.displayName.toLowerCase().includes(needle);
}
