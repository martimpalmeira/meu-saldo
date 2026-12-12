# Progresso do Meu Saldo

Especificação: [`docs/PROMPT.md`](docs/PROMPT.md). Convenções: [`CLAUDE.md`](CLAUDE.md).

## Fases

- [x] **Fase 0: Fundação** (2026-12-12)
- [ ] Fase 1: Autenticação e segurança base
- [ ] Fase 2: Contas, categorias e onboarding
- [ ] Fase 3: Transações
- [ ] Fase 4: Cartões, faturas e parcelamento
- [ ] Fase 5: Recorrências
- [ ] Fase 6: Orçamentos, metas e notificações
- [ ] Fase 7: Dashboard e relatórios
- [ ] Fase 8: Exportações
- [ ] Fase 9: PWA, polimento e acessibilidade
- [ ] Fase 10: Hardening, testes finais e deploy

### Fase 0: o que foi entregue

- Next.js 16.5 (App Router, Turbopack, Cache Components + Partial Prefetching, typed routes), React 19.3, TypeScript strict (+ `noUncheckedIndexedAccess`), pnpm 11.
- Tailwind CSS v4 + shadcn/ui (base Radix, preset Nova) com tokens da identidade visual nos temas claro e escuro; `next-themes` sem flash (claro, escuro e sistema).
- Plus Jakarta Sans via `next/font`; utilidade `money` (tabular-nums).
- Logo em SVG (símbolo + nome), favicon SVG, Apple touch icon e ícones PWA 192/512/maskable gerados do mesmo desenho; `manifest.webmanifest`.
- Layout da área logada: sidebar recolhível (desktop, atalho Ctrl/Cmd+B), navegação inferior com "+" (mobile), topo com sino e menu do usuário (tema), link "Pular para o conteúdo", botão "Novo lançamento" e atalho `N`.
- Páginas placeholder com estados vazios para todas as seções; landing simples; tela "Mais" no mobile.
- Página `/design` (apenas em dev) com paleta, contraste ao vivo, tipografia e componentes nos dois temas.
- Validação de env com `@t3-oss/env-nextjs` (importada no `next.config.ts`: build falha se faltar variável); `.env.example` completo.
- Drizzle ORM + `pg`, migração inicial vazia, scripts `db:*`, `docker-compose.yml` opcional com Postgres 18.
- Vitest (unit + DOM), Playwright (desktop + mobile), ESLint + Prettier, Husky + lint-staged, GitHub Actions, Dependabot.

## Decisões

| Data       | Decisão                                                                                                                                                                                                                                           | Motivo                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-12 | Driver `pg` (node-postgres) + `attachDatabasePool` da Vercel, em vez do driver HTTP do Neon                                                                                                                                                       | Suporta transações interativas (parcelas, faturas), funciona com Neon, Postgres local e CI; é o caminho recomendado para Vercel Fluid compute.                                                         |
| 2026-12-12 | Cache Components + Partial Prefetching ligados (padrão do Next 16.5)                                                                                                                                                                              | Serão o padrão na próxima major. Exige `<Suspense>` em volta de dados de sessão.                                                                                                                       |
| 2026-12-12 | Token "accent" da spec (âmbar) virou `highlight`; o `accent` do shadcn continua neutro                                                                                                                                                            | Os componentes shadcn usam `accent` como cor de hover em menus; âmbar ali ficaria estranho.                                                                                                            |
| 2026-12-12 | Ajustes de contraste (validados por teste): `warning` claro `#B7791F` → `#94600F` (texto 5,3:1); novo `primary-soft-foreground` `#0E6B4D` claro (5,7:1 sobre `primary-soft`); borda de campo `--input` `#838D88` claro e `#67736D` escuro (≥ 3:1) | `#B7791F` dava 3,6:1 (abaixo de 4,5:1 para texto); `primary` sobre `primary-soft` dava 4,3:1; borda `#E4E7E3` não atinge 3:1 para controles (WCAG 1.4.11). `border` segue como na spec para divisores. |
| 2026-12-12 | 12 cores de categoria como variáveis `--cat-1..12` com versões por tema; categorias guardam a chave                                                                                                                                               | Contraste ≥ 4,5:1 nos dois temas e distância perceptual ΔE ≥ 15 entre elas, testados.                                                                                                                  |
| 2026-12-12 | Botões e campos com 40px de altura padrão (shadcn vem com 32px)                                                                                                                                                                                   | Alvos de toque confortáveis para público amplo.                                                                                                                                                        |
| 2026-12-12 | `SidebarInset` renderiza `<div>` (shadcn usa `<main>`) e textos do shadcn traduzidos                                                                                                                                                              | Evita `<main>` aninhado (achado pelo E2E) e garante interface 100% em português.                                                                                                                       |
| 2026-12-12 | Prettier sem ponto e vírgula, aspas duplas, 100 colunas, plugin Tailwind                                                                                                                                                                          | Consistente com o código gerado pelo shadcn.                                                                                                                                                           |
| 2026-12-12 | Variáveis das fases futuras ficam opcionais no schema de env e passam a obrigatórias na fase em que forem usadas                                                                                                                                  | Permite rodar o projeto agora só com `DATABASE_URL`.                                                                                                                                                   |
| 2026-12-12 | E2E roda contra `next start` na porta 3100 (build de produção)                                                                                                                                                                                    | Mais próximo do ambiente real e permite testar que `/design` some em produção.                                                                                                                         |

## Pendências

- [ ] **Dono do projeto:** criar o banco Neon (branch de desenvolvimento) e colocar a `DATABASE_URL` em `.env.local`; depois rodar `pnpm db:migrate`. Alternativa: `docker compose up -d` (Docker Desktop precisa estar aberto). Até lá, `.env.local` aponta para o Postgres local do docker compose.
- [ ] **Dono do projeto:** criar o repositório no GitHub e enviar o código (o CI roda em cada PR).
- [ ] Persistir o estado recolhido da sidebar lendo o cookie `sidebar_state` no servidor (junto com a sessão, Fase 1).
- [ ] Saudação por horário ("Boa noite, Ana") e seletor de mês no Início (Fase 7, depende do fuso do usuário).
- [ ] `pnpm audit`: 1 vulnerabilidade moderada (esbuild antigo dentro do `drizzle-kit`, só em desenvolvimento; nenhuma alta/crítica). Reavaliar quando o drizzle-kit atualizar.
- [ ] Na página `/design`, o painel claro herda alguns estilos `dark:` quando o app está no tema escuro (limitação do seletor `.dark *`; só afeta essa página de dev).
