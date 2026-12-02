import type { ComponentProps } from "react";
import { Badge } from "@/components/reui/badge";
import { daysUntil } from "@/lib/format";
import type { Project } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

/** A badge a size up from lg, with the text around it (the projects list and board bump their text there). */
export const largeBadge = "lg:h-6 lg:px-2 lg:text-sm";

type Attention ={ label: string; variant: NonNullable<ComponentProps<typeof Badge>["variant"]> };

/** The one thing about a project that most needs a look: the client sent something back, it is overdue, or it waits on the client. */
export function attentionOf({ approvals, dueDate, status }: Pick<Project, "approvals" | "dueDate" | "status">): Attention | null {
  if (approvals.changesRequested > 0) {
    return {
      label: approvals.changesRequested > 1 ? `${approvals.changesRequested} changes requested` : "Changes requested",
      variant: "destructive-light",
    };
  }
  if (dueDate && (status === "Active" || status === "Planning") && daysUntil(dueDate) < 0) {
    return { label: "Overdue", variant: "destructive-light" };
  }
  // Neutral on purpose: colour is already used by the status and the stage bar.
  if (approvals.pending > 0) {
    return { label: "Waiting on client", variant: "outline" };
  }
  return null;
}

export function AttentionBadge({ project, className }: { project: Pick<Project, "approvals" | "dueDate" | "status">; className?: string }) {
  const attention = attentionOf(project);
  return attention ? (
    // The neutral outline would print its text in the main colour (white in the dark theme); a note, not a warning, reads grey.
    <Badge variant={attention.variant} className={cn(largeBadge, attention.variant === "outline" && "text-muted-foreground", className)}>
      {attention.label}
    </Badge>
  ) : null;
}
