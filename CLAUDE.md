# CLAUDE.md

## VISÃO GERAL DO PROJETO

Você está desenvolvendo uma aplicação web de mapas mentais colaborativos inspirada no:
- Miro → canvas infinito, conexões, drag and drop, colaboração visual
- Notion → organização hierárquica, databases, páginas, blocos e UX minimalista

O objetivo é criar um sistema híbrido entre:
- quadro visual infinito
- workspace organizado
- gestão de conhecimento
- produtividade colaborativa

O produto deve ser:
- extremamente fluido
- moderno
- modular
- escalável
- visualmente limpo
- altamente intuitivo

---

# STACK PRINCIPAL

## Frontend
- Next.js (App Router)
- TypeScript
- TailwindCSS
- shadcn/ui
- Zustand
- Framer Motion
- React Flow (canvas e nodes)
- TipTap (editor rico)
- dnd-kit
- TanStack Query

## Backend
- Supabase
OU
- PostgreSQL + Prisma + Express/Fastify

## Realtime
- Liveblocks
OU
- Supabase Realtime

## Infra
- Vercel
- Cloudflare
- S3 compatible storage

---

# CONCEITO CENTRAL

A aplicação funciona como um:
- canvas infinito
- sistema de páginas
- organizador de conhecimento
- gerenciador visual

Cada workspace possui:
- páginas
- mapas mentais
- databases
- documentos
- quadros

Tudo pode se conectar visualmente.

---

# FUNCIONALIDADES PRINCIPAIS

## 1. Canvas Infinito

Sistema parecido com Miro:
- zoom
- pan
- seleção múltipla
- drag and drop
- grid opcional
- snapping
- mini mapa
- atalhos de teclado
- conexão entre elementos

## 2. Nodes Inteligentes

Cada node pode ser:
- texto
- checklist
- imagem
- vídeo
- link
- código
- database
- página
- IA
- task
- nota

Todos os nodes:
- redimensionáveis
- conectáveis
- editáveis inline
- duplicáveis
- agrupáveis

## 3. Organização Estilo Notion

Sidebar hierárquica:
- workspace
- páginas
- subpáginas
- favoritos
- recentes
- templates

Sistema:
- drag na sidebar
- breadcrumbs
- busca global
- tags
- backlinks
- referências

## 4. Sistema de Databases

Databases estilo Notion:
- tabela
- kanban
- calendário
- timeline
- gallery

Campos:
- texto
- status
- select
- multi-select
- data
- usuário
- relation
- checkbox

## 5. Colaboração em Tempo Real

- múltiplos usuários
- cursores em tempo real
- presença online
- edição simultânea
- comentários
- permissões
- histórico

## 6. Sistema de IA

IA integrada para:
- gerar mapas mentais
- resumir conteúdo
- organizar nodes
- criar conexões automáticas
- gerar documentação
- transformar texto em mapa

---

# REGRAS DE UX

## UX PRINCIPAL

A experiência deve ser:
- extremamente rápida
- minimalista
- sem poluição visual
- suave
- intuitiva
- focada em produtividade

Inspirar-se em:
- Notion
- Miro
- Figma
- Linear
- Framer

## INTERAÇÕES

Todas interações devem ter:
- animações suaves
- feedback visual imediato
- estados de hover
- microinterações
- atalhos de teclado

## PERFORMANCE

Prioridades:
- 60fps constante
- virtualização
- lazy loading
- otimização de render
- evitar re-renderizações
- debounce inteligente

---

# ESTRUTURA DE PASTAS

```txt
src/
├── app/
├── components/
│   ├── canvas/
│   ├── nodes/
│   ├── sidebar/
│   ├── editor/
│   ├── ui/
│   └── layout/
├── hooks/
├── stores/
├── services/
├── lib/
├── types/
├── styles/
├── features/
│   ├── auth/
│   ├── workspace/
│   ├── realtime/
│   ├── ai/
│   ├── editor/
│   └── database/
└── utils/