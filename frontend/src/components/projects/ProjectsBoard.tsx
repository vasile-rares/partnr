"use client";

import { CircleCheckIcon, CircleDashedIcon, CircleDotIcon, CirclePauseIcon, FolderKanbanIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import { AttentionBadge, largeBadge } from "@/components/projects/AttentionBadge";
import { StageSegments } from "@/components/projects/StageSegments";
import { Badge } from "@/components/reui/badge";
import { IconTile } from "@/components/reui/icon-tile";
import { Frame, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
  KanbanItem,
  KanbanItemHandle,
  KanbanOverlay,
  type KanbanCommitMeta,
} from "@/components/reui/kanban";
import { formatDateInYear } from "@/lib/format";
import { projectStatuses, type Project, type ProjectStatus } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

// A size up from lg, like the text: the page around the board is bigger there, and compact parts look lost in it.
// The colours are the status badge's (see ProjectStatusBadge): green runs, amber waits, grey has not started or is done.
const columnIcons: Record<ProjectStatus, ReactNode> = {
  Planning: <CircleDashedIcon className="size-4 text-muted-foreground lg:size-5" />,
  Active: <CircleDotIcon className="size-4 text-success-foreground lg:size-5 dark:text-success" />,
  OnHold: <CirclePauseIcon className="size-4 text-warning-foreground lg:size-5 dark:text-warning" />,
  Completed: <CircleCheckIcon className="size-4 text-muted-foreground lg:size-5" />,
};

export type ProjectColumns = Record<string, Project[]>;

export function groupByStatus(projects: Project[]): ProjectColumns {
  return Object.fromEntries(projectStatuses.map(({ value }) => [value, projects.filter((project) => project.status === value)]));
}

function ProjectCard({ project, workspaceId }: { project: Project; workspaceId: string }) {
  return (
    // An archived project is read-only, so its card cannot be dragged to another status.
    <KanbanItem value={project.id} disabled={project.archivedAtUtc !== null}>
      <KanbanItemHandle>
        <Frame variant="ghost" spacing="sm" className="p-0">
          <FramePanel className="p-3 lg:p-4">
            <div className="project-card flex flex-col gap-2 lg:gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col">
                  <Link href={`/w/${workspaceId}/projects/${project.id}`} className="truncate text-sm font-medium hover:underline lg:text-base">
                    {project.name}
                  </Link>
                  <span className="truncate text-xs text-muted-foreground lg:text-sm">{project.client.displayName}</span>
                </div>
                <ClientAvatar name={project.client.displayName} className="size-8 lg:size-9" />
              </div>
              <StageSegments stages={project.stages} />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground lg:text-sm">
                <span>{project.dueDate ? `Due ${formatDateInYear(project.dueDate)}` : "No due date"}</span>
                {project.archivedAtUtc ? (
                  <Badge variant="outline" className={largeBadge}>
                    Archived
                  </Badge>
                ) : (
                  <AttentionBadge project={project} />
                )}
              </div>
            </div>
          </FramePanel>
        </Frame>
      </KanbanItemHandle>
    </KanbanItem>
  );
}

type ProjectsBoardProps = {
  workspaceId: string;
  projects: Project[];
  /** Called as a card is dragged over another column, to show it there at once. */
  onChange: (columns: ProjectColumns) => void;
  /** Called once when the card is dropped, with the board as it was before the drag. */
  onCommit: (columns: ProjectColumns, previous: ProjectColumns) => void;
};

/** The projects as one column per status. The order inside a column is the list's, so only moving between columns means anything. */
export function ProjectsBoard({ workspaceId, projects, onChange, onCommit }: ProjectsBoardProps) {
  const columns = groupByStatus(projects);

  return (
    <Kanban
      value={columns}
      onValueChange={onChange}
      onValueCommit={(next: ProjectColumns, meta: KanbanCommitMeta<Project>) => onCommit(next, meta.previousValue)}
      restoreOnCancel
      getItemValue={(project) => project.id}
    >
      <KanbanBoard className="projects-board grid auto-rows-fr grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        {projectStatuses.map(({ value, label }) => (
          <KanbanColumn key={value} value={value}>
            <Frame spacing="sm" className="project-board-column h-full">
              <FrameHeader className="flex flex-row items-center gap-2">
                {columnIcons[value]}
                <FrameTitle className="lg:text-base">{label}</FrameTitle>
                <Badge variant="outline" className={cn("ml-auto tabular-nums", largeBadge)}>
                  {columns[value].length}
                </Badge>
              </FrameHeader>
              <KanbanColumnContent value={value} className="flex min-h-16 flex-col gap-2 p-0.5">
                {columns[value].map((project) => (
                  <ProjectCard key={project.id} project={project} workspaceId={workspaceId} />
                ))}
                {columns[value].length === 0 ? (
                  // Also where a card can be dropped, so it says so.
                  <div className="project-board-empty flex min-h-48 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-muted/30 px-3 py-8 text-center">
                    <IconTile variant="elevated" className="border-0 shadow-none dark:border-0" aria-hidden>
                      <FolderKanbanIcon />
                    </IconTile>
                    <div className="flex flex-col gap-0.5">
                      <p className="text-sm font-medium lg:text-base">No projects</p>
                      <p className="text-xs text-muted-foreground lg:text-sm">Drop one here</p>
                    </div>
                  </div>
                ) : null}
              </KanbanColumnContent>
            </Frame>
          </KanbanColumn>
        ))}
      </KanbanBoard>
      <KanbanOverlay className="rounded-md border-2 border-dashed bg-muted/10" />
    </Kanban>
  );
}
