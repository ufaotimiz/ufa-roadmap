"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Hash, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { NewWorkspaceDialog } from "@/features/workspace/components/NewWorkspaceDialog";
import type { WorkspaceListItem } from "@/features/workspace/server/queries";

export function Sidebar({ workspaces }: { workspaces: WorkspaceListItem[] }) {
  const pathname = usePathname();
  const currentSlug = pathname.split("/")[2];

  return (
    <aside className="flex h-svh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="flex h-12 items-center px-4">
        <Link href="/app" className="font-semibold tracking-tight">
          Roadmap
        </Link>
      </div>
      <Separator />

      <nav className="flex-1 overflow-y-auto p-2">
        <div className="flex items-center justify-between px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
          <span>Workspaces</span>
          <NewWorkspaceDialog
            trigger={
              <Button size="icon-xs" variant="ghost" aria-label="Novo workspace">
                <Plus className="size-3" />
              </Button>
            }
          />
        </div>

        {workspaces.length === 0 ? (
          <p className="px-2 py-2 text-xs text-muted-foreground">
            Nenhum workspace ainda.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {workspaces.map((ws) => (
              <li key={ws.id}>
                <Link
                  href={`/app/${ws.slug}`}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                    "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    currentSlug === ws.slug &&
                      "bg-sidebar-accent text-sidebar-accent-foreground",
                  )}
                >
                  {ws.icon ? (
                    <span className="text-base leading-none">{ws.icon}</span>
                  ) : (
                    <Hash className="size-4 text-muted-foreground" />
                  )}
                  <span className="truncate">{ws.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </nav>
    </aside>
  );
}
