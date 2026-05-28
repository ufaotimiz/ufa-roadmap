import { notFound } from "next/navigation";

import { getWorkspaceBySlug } from "@/features/workspace/server/queries";

type Props = { params: Promise<{ workspace: string }> };

export async function generateMetadata({ params }: Props) {
  const { workspace: slug } = await params;
  const ws = await getWorkspaceBySlug(slug);
  return { title: ws ? `${ws.name} — Roadmap` : "Workspace — Roadmap" };
}

export default async function WorkspaceHome({ params }: Props) {
  const { workspace: slug } = await params;
  const ws = await getWorkspaceBySlug(slug);
  if (!ws) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{ws.name}</h1>
        <p className="text-sm text-muted-foreground">
          <code>/{ws.slug}</code>
        </p>
      </header>

      <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
        Páginas, canvas e databases aparecerão aqui.
        <br />
        <span className="text-xs">
          (Bloco 2 do roadmap — em construção)
        </span>
      </div>
    </div>
  );
}
