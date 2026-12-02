import { FolderKanbanIcon } from "lucide-react";
import type { ReactNode } from "react";
import { IconTile } from "@/components/reui/icon-tile";

type ProjectsEmptyStateProps = {
  title: string;
  /** One line that says what to do about it. */
  children?: ReactNode;
  /** A button, when there is something to undo. */
  action?: ReactNode;
};

/** What the projects page shows in place of a list: a dashed block with the project icon, what is missing and what to do. */
export function ProjectsEmptyState({ title, children, action }: ProjectsEmptyStateProps) {
  return (
    <div className="projects-empty flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center">
      <IconTile variant="elevated" size="lg" className="border-0 shadow-none dark:border-0" aria-hidden>
        <FolderKanbanIcon />
      </IconTile>
      <div className="flex flex-col gap-1">
        <p className="text-base font-medium lg:text-lg">{title}</p>
        {children ? <p className="max-w-md text-sm text-muted-foreground lg:text-base">{children}</p> : null}
      </div>
      {action}
    </div>
  );
}
