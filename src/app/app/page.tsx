import Link from "next/link";
import { Hash, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listMyWorkspaces } from "@/features/workspace/server/queries";
import { NewWorkspaceDialog } from "@/features/workspace/components/NewWorkspaceDialog";

export const metadata = { title: "Workspaces — Roadmap" };

export default async function AppHome() {
  const workspaces = await listMyWorkspaces();

  if (workspaces.length === 0) {
    return (
      <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight">
            Bem-vindo ao Roadmap
          </h1>
          <p className="text-muted-foreground">
            Crie seu primeiro workspace para começar a mapear ideias.
          </p>
        </div>
        <NewWorkspaceDialog
          trigger={
            <Button size="lg">
              <Plus className="mr-2 size-4" />
              Criar workspace
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">
          Seus workspaces
        </h1>
        <NewWorkspaceDialog />
      </div>

      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {workspaces.map((ws) => (
          <li key={ws.id}>
            <Link href={`/app/${ws.slug}`} className="block">
              <Card className="transition-colors hover:bg-muted/40">
                <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                  <div className="flex size-9 items-center justify-center rounded-md bg-muted text-base">
                    {ws.icon ?? <Hash className="size-4 text-muted-foreground" />}
                  </div>
                  <CardTitle className="text-base">{ws.name}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground">
                  <code className="text-xs">/{ws.slug}</code>
                </CardContent>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
