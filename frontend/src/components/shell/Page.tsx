import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { NotificationsBell } from "@/components/notifications/NotificationsBell";
import { WhenSidebarHidden } from "@/components/shell/SidebarVisibility";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export type Crumb = { label: string; href?: string };

type PageFrameProps = {
  /** Where this page sits; the last one is the page itself. */
  crumbs: Crumb[];
  children: ReactNode;
};

/** The top bar (sidebar toggle and breadcrumb) and the content column of a page inside the app shell: it grows to the width of the screen, up to a limit. */
export function Page({ crumbs, children }: PageFrameProps) {
  return (
    <>
      <header className="page-topbar sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-2 border-b bg-background px-4 py-2">
        <WhenSidebarHidden>
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-1 data-vertical:h-4 data-vertical:self-center" />
        </WhenSidebarHidden>
        <Breadcrumb>
          <BreadcrumbList>
            {crumbs.map((crumb, index) => (
              <Fragment key={crumb.label}>
                {index > 0 ? <BreadcrumbSeparator /> : null}
                <BreadcrumbItem>
                  {index === crumbs.length - 1 || !crumb.href ? (
                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink render={<Link href={crumb.href} />}>{crumb.label}</BreadcrumbLink>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
        <div className="page-topbar-actions ml-auto">
          <WhenSidebarHidden>
            <NotificationsBell placement="topbar" />
          </WhenSidebarHidden>
        </div>
      </header>
      <div className="page-content mx-auto w-full max-w-384 px-6 py-8">{children}</div>
    </>
  );
}
