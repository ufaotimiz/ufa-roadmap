# Roadmap

Aplicação web de **mapas mentais colaborativos** — híbrido entre Miro (canvas infinito) e Notion (hierarquia, databases, blocos). Construída com Next.js, Supabase, React Flow, TipTap e Yjs.

> **Status:** Bloco 1 (Foundation) implementado — scaffolding, auth e workspaces. Páginas/canvas (Bloco 2+) ainda não.

## Documentação

- [`CLAUDE.md`](./CLAUDE.md) — visão do produto, stack, funcionalidades-alvo.
- [`ARQUITETURA.md`](./ARQUITETURA.md) — decisões técnicas, schema, fluxos, roadmap.

## Stack

Next.js 16 (App Router) · TypeScript · TailwindCSS 4 · shadcn/ui · Supabase (Postgres + Auth + Realtime + Storage) · TanStack Query · Zustand · Framer Motion · React Flow · TipTap · Yjs.

## Setup

### 1. Pré-requisitos

- Node 20+ (testado em 24)
- pnpm 11+ (`npm install -g pnpm`)
- Conta no [Supabase](https://supabase.com) (free tier basta)

### 2. Clonar e instalar

```bash
pnpm install
```

### 3. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com) → **New Project**.
2. Em **Project Settings → API**, copie `URL`, `anon key` e `service_role key`.
3. Crie `.env.local` na raiz com:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   SUPABASE_SERVICE_ROLE_KEY=...
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```
   (use `.env.example` como referência)
4. No **SQL Editor** do Supabase Studio, cole o conteúdo de [`supabase/migrations/0001_init.sql`](./supabase/migrations/0001_init.sql) e execute.
5. Em **Authentication → URL Configuration**, adicione `http://localhost:3000/auth/callback` em **Redirect URLs**.
6. (Opcional) Em **Authentication → Providers**, habilite Google e/ou GitHub OAuth com seus credentials.

### 4. Rodar

```bash
pnpm dev
```

Abra <http://localhost:3000>.

### 5. Conectar Supabase CLI (opcional, para gerar tipos)

```bash
pnpm dlx supabase link --project-ref <ref>
pnpm gen:types
```

## Scripts

| Script | O quê |
|---|---|
| `pnpm dev` | Dev server (Next.js) |
| `pnpm build` | Build de produção |
| `pnpm start` | Serve build de produção |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm format` | Prettier write |
| `pnpm format:check` | Prettier check |
| `pnpm gen:types` | Gerar tipos do banco (precisa CLI linked) |

## Estrutura

Veja [`ARQUITETURA.md §10`](./ARQUITETURA.md#10-estrutura-de-pastas-detalhada). Resumindo:

```
src/
├── app/             # rotas Next (marketing, auth, app autenticado)
├── features/        # auth, workspace, canvas, editor, database, ai, realtime, comments
├── components/      # ui (shadcn), layout, shared
├── lib/supabase/    # client, server, middleware, types
└── ...
supabase/
└── migrations/      # SQL versionado
```

## Fluxo de auth atual

1. `/` é a landing pública.
2. `/login` faz signup/signin (email/senha + OAuth Google/GitHub).
3. `/auth/callback` troca o `code` por sessão.
4. `/app` requer sessão (middleware redireciona se ausente) e lista workspaces.
5. `/app/<slug>` é a home placeholder do workspace — canvas/pages no Bloco 2.

## Próximos passos

Roadmap em [`ARQUITETURA.md §13`](./ARQUITETURA.md#13-roadmap-de-implementação-sequência-sugerida). Próximo bloco: **Sidebar + páginas** (hierarquia, fractional indexing, drag).
