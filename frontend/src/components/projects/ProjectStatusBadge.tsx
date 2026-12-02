import { CheckIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Badge } from "@/components/reui/badge";
import { statusLabel, type ProjectStatus } from "@/lib/projects/types";
import { cn } from "@/lib/utils";

// Green is what is running, amber what is paused; what has not started and what is finished are neutral (a ring, a fill with a tick).
const variants: Record<ProjectStatus, ComponentProps<typeof Badge>["variant"]> = {
  Planning: "outline",
  Active: "success-light",
  OnHold: "warning-light",
  Completed: "secondary",
};

// The dot takes the badge's own colour, except on the neutral one, where it is a quiet grey.
const dots: Record<ProjectStatus, string> = {
  Planning: "bg-muted-foreground",
  Active: "bg-current",
  OnHold: "bg-current",
  Completed: "",
};

export function ProjectStatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  return (
    <Badge variant={variants[status]} className={cn("gap-1.5", className)}>
      {status === "Completed" ? <CheckIcon aria-hidden /> : <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dots[status])} />}
      {statusLabel(status)}
    </Badge>
  );
}
