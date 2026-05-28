# ARQUITETURA

Documento técnico de referência. Complementa o `CLAUDE.md`, que descreve o **produto**; aqui descrevemos **como construí-lo**.

Stack decidida: **Supabase (Postgres + Auth + Storage + Realtime + RLS) + Next.js (App Router)**.
CRDT no client (**Yjs**) por cima do Supabase Realtime/broadcast quando precisarmos de edição colaborativa fina.

---

## 1. Visão arquitetural

```txt
┌────────────────────────────────────────────────────────────────┐
│                         BROWSER (Client)                       │
│                                                                │
│  Next.js (App Router) — Server Components + Client Components  │
│  ┌────────────┐  ┌──────────────┐  ┌──────────────────────┐    │
│  │  Canvas    │  │  Sidebar /   │  │  Editor (TipTap)     │    │
│  │ React Flow │  │  Páginas     │  │  Nodes / Blocos      │    │
│  └─────┬──────┘  └──────┬───────┘  └──────────┬───────────┘    │
│        │                │                     │                │
│        └──────── Zustand (UI state) ──────────┘                │
│        Yjs (CRDT) ◄─── awareness/cursores ───►                 │
│        TanStack Query (server cache)                           │
└──────────────────────────────┬─────────────────────────────────┘
                               │ HTTPS / WSS
                               ▼
┌────────────────────────────────────────────────────────────────┐
│                          SUPABASE                              │
│  ┌────────────┐  ┌──────────┐  ┌─────────┐  ┌──────────────┐   │
│  │ Postgres   │  │ Realtime │  │ Storage │  │ Auth (GoTrue)│   │
│  │ + RLS      │  │ (WS)     │  │ (S3-c)  │  │              │   │
│  └────────────┘  └──────────┘  └─────────┘  └──────────────┘   │
│  Edge Functions (Deno) — IA, webhooks, jobs                    │
└──────────────────────────────┬─────────────────────────────────┘
                               │
                               ▼
        Providers externos: OpenAI/Anthropic (IA), CDN (Cloudflare)
```

**Princípios:**
- Server Components para shells e dados estáticos; Client Components para canvas/editor/realtime.
- Estado dividido por escopo: **UI** (Zustand) · **Server cache** (TanStack Query) · **Colaborativo** (Yjs doc).
- Postgres é fonte de verdade; Realtime é canal de notificação + transporte de CRDT updates.
- Autorização **sempre** via RLS no banco — nunca confiar só no client.

---

## 2. Stack consolidada

| Camada | Tecnologia | Por quê |
|---|---|---|
| Framework | Next.js 14+ (App Router) | RSC, streaming, edge runtime, ecossistema |
| Linguagem | TypeScript estrito | Tipos compartilhados client/server via Supabase codegen |
| Estilo | TailwindCSS + shadcn/ui | Velocidade + consistência minimalista |
| UI animação | Framer Motion | Microinterações suaves |
| Canvas | React Flow | Nodes/edges customizáveis, performance ok com virtualização |
| Editor de texto | TipTap (ProseMirror) | Blocos extensíveis, colab via Yjs nativa |
| Drag & drop (sidebar) | dnd-kit | Acessível, leve, fora do canvas |
| Estado UI | Zustand | Simples, sem boilerplate |
| Server cache | TanStack Query | Cache, invalidação, mutações otimistas |
| Realtime | Supabase Realtime (postgres_changes + broadcast + presence) | Já incluso na stack |
| CRDT | Yjs + y-supabase (provider broadcast) | Edição concorrente sem conflitos no canvas/editor |
| Backend | Supabase | Postgres gerenciado, RLS, Auth, Storage, Edge Functions |
| IA | Edge Functions chamando OpenAI/Anthropic | Streaming, sem expor chave |
| Hosting | Vercel | Edge runtime, ISR, preview deploys |
| CDN/Edge | Cloudflare (opcional) | Cache de assets pesados, R2 se Supabase Storage não bastar |

---

## 3. Modelo de dados (Postgres)

Schema base. Todos os IDs são `uuid` (`gen_random_uuid()`). Todas as tabelas têm `created_at`, `updated_at` (trigger). Todas têm RLS habilitada.

### 3.1 Identidade e workspaces

```sql
-- users: gerenciado pelo Supabase Auth (auth.users). Criamos profile espelhado.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  email text unique not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  icon text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create type workspace_role as enum ('owner','admin','editor','viewer');

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role workspace_role not null default 'editor',
  invited_by uuid references public.profiles(id),
  joined_at timestamptz default now(),
  primary key (workspace_id, user_id)
);
```

### 3.2 Páginas (hierarquia Notion-like)

```sql
create type page_kind as enum ('document','canvas','database','dashboard');

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  parent_id uuid references public.pages(id) on delete cascade,
  kind page_kind not null,
  title text not null default 'Untitled',
  icon text,
  cover_url text,
  position double precision not null default 0,  -- ordenação na sidebar (fractional indexing)
  archived_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index pages_workspace_parent_idx on public.pages(workspace_id, parent_id);
create index pages_workspace_archived_idx on public.pages(workspace_id) where archived_at is null;
```

`position` usa **fractional indexing** (estilo Figma/Notion) para reordenar via drag sem reescrever vizinhos.

### 3.3 Canvas: nodes e edges

```sql
create type node_kind as enum (
  'text','checklist','image','video','link','code',
  'database','page_ref','ai','task','note','group','sticky'
);

create table public.nodes (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  kind node_kind not null,
  -- geometria
  x double precision not null default 0,
  y double precision not null default 0,
  width double precision not null default 240,
  height double precision not null default 120,
  z_index integer not null default 0,
  rotation double precision not null default 0,
  -- agrupamento
  parent_node_id uuid references public.nodes(id) on delete set null,
  -- conteúdo tipado (jsonb por flexibilidade; valida no app)
  data jsonb not null default '{}'::jsonb,
  -- estilo
  style jsonb not null default '{}'::jsonb,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index nodes_page_idx on public.nodes(page_id);
create index nodes_page_parent_idx on public.nodes(page_id, parent_node_id);

create table public.edges (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  source_node_id uuid not null references public.nodes(id) on delete cascade,
  target_node_id uuid not null references public.nodes(id) on delete cascade,
  source_handle text,
  target_handle text,
  label text,
  style jsonb not null default '{}'::jsonb,
  created_at timestamptz default now()
);
create index edges_page_idx on public.edges(page_id);
create index edges_source_idx on public.edges(source_node_id);
create index edges_target_idx on public.edges(target_node_id);
```

**Convenção `data` por `kind`:**
- `text` → `{ "tiptapDoc": <prosemirror json> }`
- `checklist` → `{ "items": [{id,text,done}] }`
- `image`/`video` → `{ "storagePath": "...", "alt": "..." }`
- `link` → `{ "url": "...", "preview": {...} }`
- `code` → `{ "language": "ts", "source": "..." }`
- `page_ref` → `{ "pageId": "uuid" }`
- `database` → `{ "databaseId": "uuid", "viewId": "uuid" }`
- `ai` → `{ "prompt": "...", "output": "...", "model": "..." }`

### 3.4 Databases (Notion-like)

```sql
create table public.databases (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  name text not null,
  schema jsonb not null default '[]'::jsonb,  -- definição de colunas
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create type database_view_kind as enum ('table','kanban','calendar','timeline','gallery');

create table public.database_views (
  id uuid primary key default gen_random_uuid(),
  database_id uuid not null references public.databases(id) on delete cascade,
  name text not null,
  kind database_view_kind not null default 'table',
  config jsonb not null default '{}'::jsonb,  -- filtros, ordenação, agrupamento
  position double precision not null default 0,
  created_at timestamptz default now()
);

create table public.database_rows (
  id uuid primary key default gen_random_uuid(),
  database_id uuid not null references public.databases(id) on delete cascade,
  properties jsonb not null default '{}'::jsonb,  -- chave = column id
  position double precision not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index database_rows_db_idx on public.database_rows(database_id);
```

**`schema` (definição de colunas):**
```json
[
  { "id":"col_1", "name":"Status", "kind":"select",
    "options":[{"id":"o1","name":"Todo","color":"gray"}] },
  { "id":"col_2", "name":"Owner",  "kind":"user" },
  { "id":"col_3", "name":"Due",    "kind":"date" }
]
```

Tipos suportados: `text` · `number` · `select` · `multi_select` · `date` · `user` · `relation` · `checkbox` · `url` · `email` · `formula` (futuro).

### 3.5 Colaboração: comentários, presença, histórico

```sql
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  node_id uuid references public.nodes(id) on delete cascade,
  parent_comment_id uuid references public.comments(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body jsonb not null,  -- TipTap doc
  resolved_at timestamptz,
  created_at timestamptz default now()
);

-- Snapshots Yjs para recuperação e histórico
create table public.doc_snapshots (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  yjs_state bytea not null,
  size_bytes integer not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now()
);
create index doc_snapshots_page_created_idx on public.doc_snapshots(page_id, created_at desc);

-- Histórico discreto de mudanças relevantes (sem ser changelog completo de CRDT)
create table public.activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  page_id uuid references public.pages(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  kind text not null,  -- 'page.created','node.deleted',...
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz default now()
);
```

### 3.6 IA e referências

```sql
create table public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  page_id uuid references public.pages(id) on delete cascade,
  node_id uuid references public.nodes(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  prompt text not null,
  output text,
  model text not null,
  tokens_in integer,
  tokens_out integer,
  status text not null default 'pending',  -- pending|streaming|done|error
  error text,
  created_at timestamptz default now()
);

-- Backlinks (referências entre páginas/nodes)
create table public.references (
  id uuid primary key default gen_random_uuid(),
  source_page_id uuid not null references public.pages(id) on delete cascade,
  source_node_id uuid references public.nodes(id) on delete cascade,
  target_page_id uuid not null references public.pages(id) on delete cascade,
  target_node_id uuid references public.nodes(id) on delete cascade,
  created_at timestamptz default now()
);
create index references_target_idx on public.references(target_page_id);
```

---

## 4. Segurança e permissões (RLS)

Padrão: **toda tabela com RLS habilitada**, política derivada da participação em `workspace_members`.

```sql
alter table public.workspaces enable row level security;
alter table public.pages       enable row level security;
alter table public.nodes       enable row level security;
-- ... idem para todas

-- helper
create or replace function public.is_member(ws_id uuid, min_role workspace_role default 'viewer')
returns boolean language sql security definer stable as $$
  select exists(
    select 1 from public.workspace_members m
    where m.workspace_id = ws_id and m.user_id = auth.uid()
      and (
        m.role = 'owner' or
        (min_role = 'viewer') or
        (min_role = 'editor' and m.role in ('owner','admin','editor')) or
        (min_role = 'admin'  and m.role in ('owner','admin'))
      )
  );
$$;

-- exemplo: nodes — leitura por membro, escrita por editor+
create policy "nodes_read"
  on public.nodes for select
  using (
    exists(
      select 1 from public.pages p
      where p.id = nodes.page_id and public.is_member(p.workspace_id, 'viewer')
    )
  );

create policy "nodes_write"
  on public.nodes for insert with check (
    exists(
      select 1 from public.pages p
      where p.id = nodes.page_id and public.is_member(p.workspace_id, 'editor')
    )
  );
```

Replicar o padrão para `pages`, `edges`, `databases*`, `comments`, `doc_snapshots`, `references`, `ai_runs`.

---

## 5. Estratégia de realtime

Três canais distintos, com responsabilidades separadas:

| Canal | Mecanismo | Caso de uso |
|---|---|---|
| **Persistente** | `postgres_changes` (Supabase) | Sincronizar listas que vivem no Postgres (lista de páginas, novos comentários, mudança de schema de database) |
| **Efêmero** | `broadcast` por sala (`page:{id}`) | Yjs updates (CRDT), movimentação de nodes durante drag, eventos de UI |
| **Presença** | `presence` por sala | Cursores, lista de quem está online, cor por usuário |

### Fluxo de edição colaborativa do canvas

```
Usuário A move node ──► Yjs aplica mutação local
                         │
                         ├─► broadcast(page:{id}, "yjs-update", encodeUpdate(...))
                         │   └─► Usuários B,C recebem e aplicam no doc local
                         │
                         └─► debounce 500ms ─► UPDATE nodes SET x,y,... WHERE id=...
                                                (única fonte de verdade Postgres)
```

- **Yjs** = baixa latência, resolve conflitos.
- **Postgres** = persistência canônica + RLS + auditoria.
- **Snapshot** do Yjs doc gravado em `doc_snapshots` a cada N minutos / N updates para recuperação rápida.

### Ordering & consistência

- Geometria (`x,y,w,h`) e `data` jsonb dos nodes têm **Postgres como fonte de verdade após debounce**.
- TipTap doc do node `text` é editado via Yjs e persistido como Y-state + snapshot JSON em `data.tiptapDoc`.
- `position` em pages/rows/views usa fractional indexing — mutação local imediata, sync via postgres_changes.

---

## 6. Camadas do frontend

### 6.1 Limites cliente/servidor

| Componente | Tipo | Motivo |
|---|---|---|
| App shell, sidebar (lista inicial), página de settings | RSC | Dados estáticos, SEO, primeiro paint rápido |
| Canvas (React Flow) | Client | Interatividade contínua, refs, animação |
| Editor (TipTap) | Client | Editor stateful + Yjs |
| Listagens com filtros dinâmicos | Client (TanStack Query) | Cache + invalidação |
| Auth callbacks | Route Handlers | Token exchange |

### 6.2 Estado

```
┌─ Server cache ──────────────────────┐  ┌─ UI state ─────────────────┐
│ TanStack Query                       │  │ Zustand                    │
│ - pages, members, db schemas         │  │ - canvas viewport (zoom,pan)│
│ - listagens, paginação               │  │ - sidebar open, modais     │
│ - mutações otimistas                 │  │ - seleção atual            │
└──────────────────────────────────────┘  └────────────────────────────┘

┌─ Realtime / colaborativo ───────────────────────────────────────────┐
│ Yjs Doc por página                                                  │
│ - shared types: Y.Map(nodes), Y.Map(edges), Y.XmlFragment(tiptap)   │
│ - awareness: cursores, seleção remota                               │
│ - provider: SupabaseBroadcastProvider                               │
└─────────────────────────────────────────────────────────────────────┘
```

### 6.3 Performance

- React Flow com `onlyRenderVisibleElements` quando >300 nodes.
- Virtualização da sidebar (`@tanstack/react-virtual`).
- `useTransition` para mudanças não urgentes.
- `requestAnimationFrame` para drag; commit ao Postgres em `debounce(500ms)`.
- Imagens via `next/image` + Supabase Storage transformations.
- Web Worker para parsing pesado (importação Markdown, OPML).
- Code-split por feature (`features/database`, `features/ai`).

---

## 7. Auth

- Supabase Auth (email/senha + OAuth Google, GitHub).
- Middleware Next.js (`middleware.ts`) refresca sessão e protege rotas `/(app)/*`.
- Trigger `on_auth_user_created` cria `profiles` row automaticamente.
- Convites a workspace: tabela `workspace_invites(token, email, role, expires_at)`; Edge Function envia email; aceite cria `workspace_members`.

---

## 8. Storage

- **Bucket `attachments`** — imagens, vídeos, arquivos de nodes. Path: `workspaces/{ws}/pages/{page}/{uuid}.{ext}`. Política RLS: leitura/escrita por membros.
- **Bucket `avatars`** — público, owner-only write.
- **Bucket `covers`** — covers de páginas.
- Limites de tamanho via policy; upload direto signed URL.

---

## 9. IA (Edge Functions)

Endpoints:
- `POST /ai/generate-map` — texto → árvore de nodes + edges
- `POST /ai/summarize` — page/node → resumo
- `POST /ai/organize` — array de nodes → clusters/posições sugeridas
- `POST /ai/complete` — completion contextual no editor

Padrões:
- Streaming via Server-Sent Events para feedback imediato no node `ai`.
- Cada execução grava em `ai_runs` (audit + retry).
- Chaves de provider em secrets do Supabase, nunca no client.
- Rate limit por `user_id` via tabela `ai_runs` (count na última hora).

---

## 10. Estrutura de pastas detalhada

```txt
src/
├── app/
│   ├── (marketing)/             # landing, pricing, login
│   │   └── page.tsx
│   ├── (auth)/
│   │   ├── login/
│   │   └── callback/route.ts
│   ├── (app)/
│   │   ├── layout.tsx           # sidebar + topbar (RSC shell)
│   │   ├── [workspace]/
│   │   │   ├── page.tsx         # home do workspace
│   │   │   ├── settings/
│   │   │   └── p/[pageId]/
│   │   │       └── page.tsx     # renderiza canvas/doc/db
│   │   └── api/
│   │       └── ai/...           # passthroughs se necessário
│   └── layout.tsx
│
├── features/
│   ├── auth/
│   │   ├── components/
│   │   ├── hooks/
│   │   └── server/              # actions, route handlers
│   ├── workspace/
│   │   ├── components/
│   │   ├── hooks/
│   │   └── queries.ts           # TanStack Query
│   ├── canvas/
│   │   ├── components/          # Canvas, MiniMap, Toolbar
│   │   ├── nodes/               # TextNode, ChecklistNode, ...
│   │   ├── edges/
│   │   ├── hooks/
│   │   ├── store.ts             # Zustand viewport+selection
│   │   └── yjs/                 # provider, schema, helpers
│   ├── editor/                  # TipTap extensions, slash menu
│   ├── database/
│   │   ├── views/               # TableView, KanbanView, ...
│   │   ├── fields/              # SelectField, DateField, ...
│   │   └── filters/
│   ├── realtime/                # SupabaseBroadcastProvider, presence
│   ├── ai/
│   │   ├── components/          # AIPanel, StreamingOutput
│   │   ├── prompts/
│   │   └── client.ts
│   └── comments/
│
├── components/
│   ├── ui/                      # shadcn (button, dialog, ...)
│   ├── layout/                  # Sidebar, Topbar, CommandPalette
│   └── shared/
│
├── lib/
│   ├── supabase/
│   │   ├── client.ts            # browser
│   │   ├── server.ts            # RSC / route handlers
│   │   ├── middleware.ts
│   │   └── types.ts             # gerado por `supabase gen types`
│   ├── fractional-index.ts
│   ├── debounce.ts
│   └── tracing.ts
│
├── hooks/                       # hooks genéricos cross-feature
├── stores/                      # Zustand stores globais
├── types/                       # tipos compartilhados
├── styles/
│   └── globals.css
└── utils/

supabase/
├── migrations/
│   ├── 0001_init.sql
│   ├── 0002_pages_nodes.sql
│   └── ...
├── seed.sql
└── functions/
    ├── ai-generate-map/
    ├── ai-summarize/
    └── invite-accept/
```

---

## 11. Fluxos críticos

### 11.1 Abrir uma página de canvas

1. RSC `(app)/[workspace]/p/[pageId]/page.tsx` valida acesso via Supabase server client.
2. Pré-carrega `page` + últimas `nodes` + `edges` (limitadas, paginadas se muito grandes).
3. Hidrata Client Component `<CanvasPage initialNodes initialEdges/>`.
4. Client conecta Yjs provider ao canal `page:{pageId}` (broadcast + presence).
5. Carrega último `doc_snapshots` se existir, aplica updates pendentes.
6. Subscribe em `postgres_changes` filtrado por `page_id=eq.{pageId}` para mudanças "out-of-band" (ex.: outro tab, jobs).

### 11.2 Criar e mover um node

1. Usuário arrasta no canvas → React Flow chama `onNodesChange`.
2. Mutação aplicada no Yjs `Y.Map('nodes')` → broadcast automático.
3. Awareness atualiza posição do cursor remoto.
4. `debounce(500ms)` dispara mutation TanStack Query → `UPDATE nodes ...`.
5. `postgres_changes` confirma; clientes que estavam offline reconciliam pelo snapshot + delta.

### 11.3 Criar workspace + convidar membro

1. Client chama Server Action `createWorkspace(name)`.
2. Insere `workspaces` + `workspace_members(role='owner')` em transação.
3. Convite: insere `workspace_invites`, Edge Function manda email com link `/(auth)/invite?token=...`.
4. Aceite: valida token, cria `workspace_members(role)`, expira invite.

---

## 12. Observabilidade e qualidade

- **Logs:** Supabase logs + Vercel logs; correlation id por request.
- **Erros:** Sentry (browser + edge).
- **Métricas:** Vercel Analytics + tabela `activity` para BI interno.
- **Tipos:** `supabase gen types typescript --linked` no CI; `tsc --noEmit` bloqueia merge.
- **Testes:**
  - Unit: Vitest (utils, fractional-index, stores Zustand).
  - Componente: React Testing Library para nodes/views.
  - E2E: Playwright para fluxos críticos (criar página, colab 2-clients, drag node).
  - DB: testes de policy RLS com `supabase test db`.
- **Lint/format:** ESLint + Prettier + lint-staged + pré-commit.

---

## 13. Roadmap de implementação (sequência sugerida)

> Cada bloco vira épico/PR. Cada bloco é entregável.

1. **Foundation** — Next.js + Tailwind + shadcn + Supabase client/server + Auth + middleware + profiles trigger + workspaces (CRUD básico) + RLS inicial.
2. **Sidebar + páginas** — hierarquia de pages, fractional indexing, drag na sidebar (dnd-kit), criar/renomear/arquivar.
3. **Canvas mínimo** — React Flow + Zustand viewport + nodes `text`/`sticky` + edges + persistência (sem realtime ainda).
4. **Realtime + Yjs** — provider Supabase broadcast, awareness/cursores, snapshots, debounce-to-postgres.
5. **Editor TipTap** — node `text` rico, slash menu, blocos básicos, colab Yjs no node.
6. **Nodes avançados** — `checklist`, `image`, `video`, `link`, `code`, `page_ref`, `group`.
7. **Databases** — schema editor + table view + row CRUD; depois kanban, calendar, gallery, timeline.
8. **Comentários + histórico** — threads em node/page, resolução, snapshots navegáveis.
9. **IA** — node `ai`, edge functions de generate/summarize/organize, streaming.
10. **Polish** — atalhos de teclado, command palette, busca global, templates, tags, backlinks, mobile responsivo, performance pass (60fps).

---

## 14. Decisões e trade-offs registrados

- **Supabase vs. Postgres+Prisma próprio:** escolhido Supabase para velocidade de MVP, RLS nativa, realtime incluso. Trade-off: lock-in moderado e menos controle sobre edge cases de realtime. Mitigação: schema é Postgres puro, migração é viável.
- **Realtime: Supabase vs. Liveblocks:** Supabase já está no stack. Para CRDT robusto, Yjs no client por cima do broadcast cobre o caso. Se a UX de cursores/colab degradar, considerar migrar canvas+editor para Liveblocks mantendo dados em Supabase.
- **React Flow vs. canvas próprio (HTML/SVG/Canvas2D):** React Flow acelera muito o MVP. Se hit limites de performance (>1000 nodes), avaliar fork ou render Canvas2D custom.
- **Yjs persistência:** snapshots periódicos em `doc_snapshots`, não log completo de updates — economiza storage e simplifica leitura.
- **JSONB para `data` dos nodes:** flexibilidade > rigidez. Validação por Zod schema discriminado por `kind` no app.
- **Fractional indexing:** evita reescrever múltiplas linhas em reorder; biblioteca `fractional-indexing`.

---

## 15. Variáveis de ambiente (referência)

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=         # só server (route handlers/edge)
SUPABASE_JWT_SECRET=

OPENAI_API_KEY=                    # ou ANTHROPIC_API_KEY
AI_DEFAULT_MODEL=

NEXT_PUBLIC_APP_URL=
SENTRY_DSN=
```

---

Este documento evolui junto com o código. Mudanças estruturais (schema, fluxos de realtime, novas features) devem atualizar a seção correspondente no mesmo PR.
