import Link from "next/link";
import { ArrowRight, Network, PenTool, Sparkles } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";

export default function MarketingHome() {
  return (
    <main className="flex min-h-svh flex-col">
      <header className="flex h-14 items-center justify-between px-6">
        <span className="text-base font-semibold tracking-tight">Roadmap</span>
        <nav className="flex items-center gap-2">
          <Link
            href="/login"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            Entrar
          </Link>
          <Link
            href="/login?next=/app"
            className={buttonVariants({ size: "sm" })}
          >
            Começar
            <ArrowRight className="ml-1.5 size-3.5" />
          </Link>
        </nav>
      </header>

      <section className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center gap-8 px-6 text-center">
        <div className="space-y-4">
          <h1 className="text-5xl font-semibold tracking-tight md:text-6xl">
            Pense, conecte, colabore.
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-muted-foreground">
            Um híbrido entre canvas infinito e workspace organizado. Mapas
            mentais, páginas, databases — tudo conectado em tempo real.
          </p>
        </div>
        <Link
          href="/login?next=/app"
          className={buttonVariants({ size: "lg" })}
        >
          Criar workspace gratuito
          <ArrowRight className="ml-2 size-4" />
        </Link>

        <ul className="mt-12 grid w-full grid-cols-1 gap-6 text-left md:grid-cols-3">
          <Feature
            icon={<Network className="size-5" />}
            title="Canvas infinito"
            body="Zoom, pan, conexões e nodes inteligentes — como um quadro branco que cresce com você."
          />
          <Feature
            icon={<PenTool className="size-5" />}
            title="Páginas estruturadas"
            body="Hierarquia estilo Notion, com databases, kanban e editor rico."
          />
          <Feature
            icon={<Sparkles className="size-5" />}
            title="IA integrada"
            body="Transforme texto em mapas, organize ideias, resuma com um clique."
          />
        </ul>
      </section>

      <footer className="px-6 py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Roadmap
      </footer>
    </main>
  );
}

function Feature({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <li className="rounded-lg border bg-card p-5">
      <div className="mb-3 flex size-9 items-center justify-center rounded-md bg-muted text-foreground">
        {icon}
      </div>
      <h3 className="mb-1 font-medium">{title}</h3>
      <p className="text-sm text-muted-foreground">{body}</p>
    </li>
  );
}
