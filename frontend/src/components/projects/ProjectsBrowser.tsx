"use client";

import { Columns3Icon, ListIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ProjectsBoard, type ProjectColumns } from "@/components/projects/ProjectsBoard";
import { ProjectsEmptyState } from "@/components/projects/ProjectsEmptyState";
import { ProjectsTable } from "@/components/projects/ProjectsTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { sendJson } from "@/lib/api/client";
import { isFiltering, matchesFilters, noFilters, type ProjectFilters, type StatusFilter } from "@/lib/projects/filters";
import { projectStatuses, statusLabel, type Project, type ProjectStatus } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

export type ProjectsView = "table" | "board";

type ProjectsBrowserProps = {
  workspaceId: string;
  /** Every project of the workspace, archived ones too: the list hides them until "Archived" is picked. */
  projects: Project[];
  initialView: ProjectsView;
};

// With nothing picked the button shows the filter's name; the menu's first item says "All".
const statusItems = [{ value: "all", label: "Status" }, ...projectStatuses, { value: "archived", label: "Archived" }];

/** A filter with an X inside it while something is picked, which puts it back to "any". A sibling of the control, not inside it: a button cannot hold a button. */
function ClearableField({ label, active, onClear, className, children }: { label: string; active: boolean; onClear: () => void; className?: string; children: ReactNode }) {
  return (
    <div className={cn("clearable-field relative", className)}>
      {children}
      {active ? (
        <button
          type="button"
          aria-label={`Clear ${label}`}
          onClick={onClear}
          className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <XIcon className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/** The projects as a table or a board, with a search box and two filters over both; dragging a card to another column changes the project's status. */
export function ProjectsBrowser({ workspaceId, projects, initialView }: ProjectsBrowserProps) {
  const router = useRouter();
  const [view, setView] = useState<ProjectsView>(initialView);
  const [filters, setFilters] = useState<ProjectFilters>(noFilters);

  // What the page shows: the server's projects, with a status changed here until the server's answer arrives. A new list from
  // the server (after router.refresh()) replaces it.
  const [items, setItems] = useState(projects);
  const [served, setServed] = useState(projects);
  if (projects !== served) {
    setServed(projects);
    setItems(projects);
  }

  const clients = useMemo(
    () => [...new Map(projects.map((project) => [project.client.id, project.client.displayName]))].map(([value, label]) => ({ value, label })),
    [projects],
  );
  const shown = useMemo(() => items.filter((project) => matchesFilters(project, filters)), [items, filters]);

  function select(next: ProjectsView) {
    setView(next);
    const params = new URLSearchParams(window.location.search);
    if (next === "table") {
      params.delete("view");
    } else {
      params.set("view", next);
    }
    window.history.replaceState(null, "", params.size > 0 ? `?${params}` : window.location.pathname);
  }

  function showStatus(columns: ProjectColumns) {
    const statusOf = new Map(Object.entries(columns).flatMap(([status, list]) => list.map((project) => [project.id, status as ProjectStatus] as const)));
    setItems((current) => {
      const next = current.map((project) => {
        const status = statusOf.get(project.id);
        return status && status !== project.status ? { ...project, status } : project;
      });
      return next.some((project, index) => project !== current[index]) ? next : current;
    });
  }

  async function saveMoves(columns: ProjectColumns, previous: ProjectColumns) {
    const before = new Map(Object.entries(previous).flatMap(([status, list]) => list.map((project) => [project.id, status as ProjectStatus] as const)));

    for (const [status, list] of Object.entries(columns)) {
      for (const project of list) {
        const from = before.get(project.id);
        if (!from || from === status) {
          continue;
        }

        const result = await sendJson("PUT", `/api/workspaces/${workspaceId}/projects/${project.id}`, {
          name: project.name,
          description: project.description,
          startDate: project.startDate,
          dueDate: project.dueDate,
          status,
        });
        if (result.ok) {
          // The sidebar lists the active projects, and it lives in a layout that a plain update does not re-render.
          router.refresh();
        } else {
          setItems((current) => current.map((item) => (item.id === project.id ? { ...item, status: from } : item)));
          toast.error(`${project.name} is still ${statusLabel(from)}: ${result.message}`);
        }
      }
    }
  }

  return (
    <div className="projects-browser flex flex-col gap-4">
      <div className="projects-toolbar flex flex-wrap items-center justify-between gap-3">
        <div className="projects-toolbar-filters flex min-w-0 flex-wrap items-center gap-2">
          <ClearableField label="search" active={filters.text !== ""} onClear={() => setFilters((current) => ({ ...current, text: "" }))} className="w-52">
            <Input
              aria-label="Search projects"
              placeholder="Search projects…"
              value={filters.text}
              onChange={(event) => setFilters((current) => ({ ...current, text: event.target.value }))}
              className="pr-8"
            />
          </ClearableField>
          <ClearableField label="Status" active={filters.status !== "all"} onClear={() => setFilters((current) => ({ ...current, status: "all" }))}>
            <Select items={statusItems} value={filters.status} onValueChange={(status) => setFilters((current) => ({ ...current, status: status as StatusFilter }))}>
              <SelectTrigger aria-label="Status" className={cn(filters.status !== "all" && "[&_svg]:invisible")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="start" alignItemWithTrigger={false}>
                {/* The group is what gives the items room around them; without it the hover fill touches the menu's edges. */}
                <SelectGroup>
                  <SelectItem value="all">All</SelectItem>
                  {projectStatuses.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                  <SelectSeparator />
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </ClearableField>
          {clients.length > 1 ? (
            <ClearableField label="Client" active={filters.clientId !== "all"} onClear={() => setFilters((current) => ({ ...current, clientId: "all" }))}>
              <Select
                items={[{ value: "all", label: "Client" }, ...clients]}
                value={filters.clientId}
                onValueChange={(clientId) => setFilters((current) => ({ ...current, clientId: String(clientId) }))}
              >
                <SelectTrigger aria-label="Client" className={cn(filters.clientId !== "all" && "[&_svg]:invisible")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  <SelectGroup>
                    <SelectItem value="all">All</SelectItem>
                    {clients.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </ClearableField>
          ) : null}
        </div>
        <Tabs value={view} onValueChange={(value) => select(value as ProjectsView)}>
          <TabsList>
            <TabsTrigger value="table">
              <ListIcon /> Table
            </TabsTrigger>
            <TabsTrigger value="board">
              <Columns3Icon /> Board
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {shown.length === 0 ? (
        isFiltering(filters) ? (
          <ProjectsEmptyState
            title="No projects match"
            action={
              <Button variant="outline" onClick={() => setFilters(noFilters)}>
                Clear filters
              </Button>
            }
          >
            Try another search or status, or clear what you picked.
          </ProjectsEmptyState>
        ) : (
          <ProjectsEmptyState title="No active projects">Start one for a client, or pick Archived in the status filter to see the old ones.</ProjectsEmptyState>
        )
      ) : view === "board" ? (
        <ProjectsBoard workspaceId={workspaceId} projects={shown} onChange={showStatus} onCommit={saveMoves} />
      ) : (
        <ProjectsTable workspaceId={workspaceId} projects={shown} />
      )}
    </div>
  );
}
