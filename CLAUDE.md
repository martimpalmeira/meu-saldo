# Meu Saldo: guia do projeto para o Claude

@AGENTS.md

A especificação completa está em `docs/PROMPT.md` (fonte de verdade). O progresso e as decisões ficam em `PROGRESS.md`.

## Como trabalhar

- **Uma fase por vez** (seção 12 do PROMPT). No início: plano curto. No fim: lint, typecheck, testes, build, commit `feat(fase-N): ...`, `PROGRESS.md` atualizado e resumo.
- Código, nomes, commits e comentários técnicos em **inglês**. Interface, erros, e-mails e relatórios em **português do Brasil**, tom amigável e sem jargão.
- Next.js 16.5 tem APIs novas: consulte `node_modules/next/dist/docs/` antes de usar algo do framework. Mesma regra para Better Auth, Tailwind v4, Serwist e Drizzle (documentação da versão instalada).
- Decisões pequenas: decida e registre em `PROGRESS.md` > Decisões. Decisões difíceis de reverter (modelo de dados, autenticação): pergunte antes.
- Nada de `any` sem justificativa, testes falhando ou TODO em fluxos de dinheiro, autenticação e autorização.

## Comandos

| Comando                                                     | O que faz                                                              |
| ----------------------------------------------------------- | ---------------------------------------------------------------------- |
| `pnpm dev`                                                  | Servidor de desenvolvimento (http://localhost:3000)                    |
| `pnpm build` / `pnpm start`                                 | Build e servidor de produção                                           |
| `pnpm lint` / `pnpm format`                                 | ESLint (zero warnings) / Prettier                                      |
| `pnpm typecheck`                                            | `next typegen` + `tsc --noEmit`                                        |
| `pnpm test`                                                 | Vitest (projetos `unit` em node e `dom` em jsdom)                      |
| `pnpm test:e2e`                                             | Playwright contra `next start` na porta 3100 (rode `pnpm build` antes) |
| `pnpm db:generate` / `db:migrate` / `db:seed` / `db:studio` | Drizzle Kit e seed (usuário demo `demo@meusaldo.app`, 12 meses)        |

## Estrutura

```
src/
  app/
    (marketing)/   landing (/), termos, privacidade
    (auth)/        entrar, cadastro, esqueci-senha, redefinir-senha, verificar-email, verificacao-2fa
    (app)/         área logada: inicio, transacoes, contas, cartoes, categorias,
                   orcamentos, metas, recorrentes, relatorios, notificacoes, configuracoes, mais
    design/        style guide (só em desenvolvimento)
    icons/[icon]/  ícones PWA gerados do logo
    manifest.ts, icon.svg, apple-icon.tsx
  components/ ui/ (shadcn) brand/ layout/ forms/ shared/ charts/
  hooks/
  lib/            env.ts, money.ts, color-contrast.ts, utils.ts
  server/
    db/           client.ts, index.ts (singleton server-only), schema/, migrations/, seed.ts
    data/         acesso a dados SEMPRE escopado por userId
    actions/ services/ insights/ reports/ auth/
tests/unit, tests/integration (Postgres), tests/components, e2e/
```

Rotas da interface em português (`/inicio`, `/transacoes`...).

## Regras essenciais

- **Dinheiro é inteiro em centavos** (`bigint` no banco). Nunca float. Formatação só na exibição (`formatCents` em `lib/money.ts`). Valores monetários com a utilidade `money` (tabular-nums). Negativos com sinal "−" e ícone, nunca só cor.
- **Isolamento entre usuários:** toda Server Action/Route Handler valida sessão, valida entrada com Zod e confere que os recursos referenciados pertencem ao usuário. O `userId` vem da sessão, nunca do cliente. Testes de isolamento obrigatórios.
- IDs não sequenciais (UUID v7). Tabelas de domínio com `userId`, `createdAt`, `updatedAt`; índices compostos começando por `userId`.
- Transferências não contam como receita/despesa. Relatórios usam `reportDate` (compras no cartão: vencimento da fatura).
- Parcelamento: centavos restantes na **primeira** parcela. Fatura: compra antes do dia de fechamento entra na fatura do mês; no dia ou depois, na seguinte; dia 31 em mês curto = último dia.
- Cron idempotente (restrição única em `(recurringRuleId, date)`), protegido por `CRON_SECRET`.
- Logs sem dados financeiros nem tokens.

## Design

- Tokens em `src/app/globals.css` (`:root, .light` e `.dark`), validados por `tests/unit/design-tokens.test.ts` (WCAG AA). Ao mudar uma cor, rode `pnpm test`.
- Mapeamento: `primary`, `primary-soft`(+`-foreground`), `highlight` (âmbar da spec "accent"), `positive`, `negative`, `warning`, `background`, `card` (surface), `border`, `foreground`, `muted-foreground`. O `accent` do shadcn é o cinza de hover.
- Cores de categoria: `--cat-1` a `--cat-12` (`bg-cat-3`, `text-cat-3`); categorias guardam a **chave** (1–12), não o hex, para mudar com o tema.
- Raio: 8px inputs/botões (`rounded-lg`), 12px cards (`rounded-xl`). Sombras `shadow-soft` e `shadow-lifted`. Fonte Plus Jakarta Sans. Ícones `lucide-react`. Animações 150–250ms com `motion`, respeitando `prefers-reduced-motion`.
- Botões e inputs com pelo menos 40px de altura. Toda lista vazia usa `<EmptyState>`.
- Lançamento rápido: `useQuickAdd()` / `<QuickAddButton>`; atalho `N` global (ignorado em campos de texto e diálogos).
- Cache Components/PPR estão **desligados** (CSP com nonce exige renderização por requisição). Todas as páginas são dinâmicas.

## Dados do usuário (Fase 2 em diante)

- Server Actions de domínio usam `runAction(schema, input, (userId, values) => ...)` (`server/actions/_context.ts`): sessão → rate limit `mutation` → Zod → função de `server/data/*` que recebe o `userId`. Regras de negócio lançam `UserFacingError`/`NotFoundError` (`server/errors.ts`) com a mensagem em pt-BR.
- Tabelas de domínio têm `unique(userId, id)` e FKs compostas `(user_id, x_id) → (user_id, id)`: o banco recusa vínculo entre usuários. Testes de isolamento em `tests/integration/finance-isolation.test.ts`.
- Catálogos em `lib/catalog/`: ícones (`ICONS`: chave estável guardada no banco, nunca renomeie nem remova; cada ícone tem `group` e `keywords` para a busca do `<IconPicker>`), cores 1–12, categorias padrão (spec 6.7), rótulos de tipos de conta e grupos de orçamento.
- Novo usuário: `ensureUserDefaults` (hook de criação do Better Auth) cria preferências e categorias. A área logada redireciona para `/onboarding` enquanto `onboardingCompletedAt` for nulo; no E2E use `signUpVerified(page)` (pula o onboarding) ou `{ onboarding: true }`.
- Campos de dinheiro: `<MoneyInput value={bigint} onValueChange>` (+ `allowNegative`). Formulários em diálogo: `<ResponsiveDialog>`; confirmações destrutivas: `<ConfirmDialog>`.

## Transações (Fase 3 em diante)

- `server/data/transactions.ts`: CRUD, saldos (`getAccountBalances`, `getBalanceTotals`), lista com cursor e totais. Valor sempre positivo; o sinal vem de `direction` (`signedCents`). Transferência = 2 linhas com `transferGroupId`.
- Exclusão é reversível (`deletedAt`); toda consulta usa `alive(userId)`. Linhas apagadas há mais de 1 dia são purgadas em `purgeDeleted`.
- Filtros da lista vivem na URL: `lib/transaction-filters.ts` (parse/serialize puros). Datas são strings `YYYY-MM-DD` (`lib/dates.ts`), "hoje" sempre no fuso do usuário (`todayInTimeZone(prefs.timezone)`).
- Abrir o formulário: `useQuickAdd().open({ type?, accountId?, cardId?, edit? })` ou `<QuickAddButton kind="transfer">` / `<QuickAddButton cardId={id}>`.
- Cartões: calendário puro em `lib/invoice.ts` (fatura = mês do vencimento). Linhas de cartão sempre têm `invoiceId` (`ensureInvoice`); depois de mexer em linhas de cartão chame `refreshInvoices` (`server/data/invoice-core.ts`). Totais de fatura são sempre calculados, nunca guardados. Pagamento = transferência conta → cartão (`payInvoice`).
- Cron: um só, `/api/cron/daily` (`vercel.json`), protegido por `CRON_SECRET` (`isCronAuthorized`); cada tarefa precisa ser idempotente.
- Recorrências: calendário puro em `lib/recurrence.ts` (ocorrência n calculada da data inicial). Dados em `server/data/recurrences.ts`: ocorrências são lançamentos com `recurringRuleId` (único por regra e data), criadas pelo cron e por `syncRecurrences(userId, today)` nas páginas com dinheiro. Editar/excluir ocorrência usa o mesmo `scope` das parcelas ("single" / "following" / "all" = todas as futuras). `endedOn` = encerrada (desfazer reabre); `endDate` = "até quando".

## Orçamentos, metas e notificações (Fase 6 em diante)

- Cálculos puros em `lib/budgets.ts` (níveis, `dailyAllowance`, `suggestBudget`, 50/30/20) e `lib/goals.ts` (`monthlyPlan`).
- `server/data/budgets.ts`: gasto por categoria principal (`COALESCE(parentId, id)`, por `reportDate`, pendentes contam). Toda action que mexe em lançamentos passa por `withAlerts` (`server/actions/transactions.ts`), que chama `checkBudgetAlertsAfterChange`; o cron chama `checkBudgetAlerts` depois de gerar recorrências.
- Notificações: `notify(ex, userId, { dedupeKey, ... })` é idempotente (único por usuário + chave). Chaves: `budget:{80|100}:{categoryId}:{mês}`, `invoice-due:{invoiceId}`, `goal-achieved:{goalId}`.
- Aportes de meta não são lançamentos (não mexem em saldo). `refreshGoalStatus` mantém `status` coerente com o guardado.
- "Hoje" no servidor sem sessão de página: `userToday(ex, userId)` (`server/data/today.ts`).

## Início e relatórios (Fase 7 em diante)

- Período dos relatórios: `lib/report-period.ts` (parse/serialize da URL, `periodBounds`, `previousPeriod`). Relatório inteiro em `getReport(userId, period, today)` (`server/reports/report.ts`, `cache` por requisição); insights são funções puras em `server/insights/`.
- Gastos por conta e cartão: `server/reports/sources.ts` (consultas + `buildSources` puro), exibidos em `components/reports/sources-section.tsx` e no PDF. Transferências e pagamentos de fatura nunca entram como gasto: aparecem só em `movement`. Peças comuns das seções do relatório em `components/reports/parts.tsx`.
- Início: seções assíncronas em `components/dashboard/sections.tsx`, cada uma no seu `Suspense`. Próximas contas: `getUpcomingBills` (`server/data/dashboard.ts`).
- Gráficos: importe de `components/charts/lazy` (Recharts sob demanda). Séries de receita/despesa usam `var(--chart-income)`/`var(--chart-expense)`; categoria usa `var(--cat-N)`. Valide cores novas com o script do guia de dataviz.
- Usuário demo: `pnpm db:seed` (`server/services/demo-user.ts`). Para olhar as telas sem tocar no Neon: semeie o banco E2E e use a configuração `meu-saldo-preview` do `.claude/launch.json` (build de produção na porta 3102).
- Elementos irmãos nunca podem ter a mesma `key` (um `PeriodPicker` e um `Suspense` com a mesma chave deixaram a barra de período duplicada).

## Exportações (Fase 8 em diante)

- Formato pt-BR puro em `lib/export/csv.ts` (`toCsv`, `brNumber`, `brDate`; texto protegido contra fórmula) e nomes de arquivo em `lib/export/file-names.ts`.
- Route Handlers de download começam por `guardExport(kind)` (`server/export/guard.ts`: sessão + rate limit, porque o proxy não cobre `/api`) e respondem com `downloadHeaders`. No cliente, use `<DownloadButton>` (fetch + aviso de erro), não link direto.
- PDF: `server/reports/pdf/` (react-pdf, importado sob demanda na rota). Gráficos com primitivas SVG do react-pdf; nada só por cor (impressão P&B). Fonte lida de `node_modules/@fontsource/...` e incluída no build em `next.config.ts`.
- LGPD: `collectUserData`/`buildUserDataZip` (`server/export/user-data.ts`) nunca incluem senha, segredos do 2FA ou tokens. Tabela nova com `userId`? Acrescente-a ali. Exclusão: `deleteAccountAction` (`server/actions/account.ts`) → `deleteUserAccount` (cascata).
- Arquivos `"use server"` só podem exportar funções assíncronas (uma constante exportada quebra o build, mas não o typecheck nem os testes).

## PWA, site público e acessibilidade (Fase 9 em diante)

- Service worker: `src/app/sw.ts` (tipos em `tsconfig.sw.json`, checados no `pnpm typecheck`), servido por `app/serwist/[path]/route.ts` (`createSerwistRoute`, esbuild). **Nunca guarde páginas, RSC ou `/api` no cache**: só estáticos. Página offline: `/offline` (pré-cacheada). O registro fica no `SerwistProvider` (`components/providers.tsx`) e é desligado em `next dev`; para testar, use o build de produção.
- Instalação: estado global em `lib/pwa/install-store.ts` + `useInstallPrompt()`; UI em `components/pwa/` (`InstallBanner` no Início, `InstallInstructions` no onboarding e em Mais). Telas de abertura do iOS: `lib/pwa/splash.ts` + `app/splash/[name]`.
- Site público: `components/marketing/` (cabeçalho, rodapé, `LegalPage`, mockups feitos com os tokens). Textos legais em `app/(marketing)/termos` e `privacidade`; fatos compartilhados em `lib/legal.ts`. Mudou algo que a Política descreve (fornecedor novo, dado novo, prazo)? Atualize a página e `LEGAL.updatedAt`.
- Estados: `(app)/loading.tsx`, `(app)/error.tsx` e `error.tsx` (`<ErrorState>`, prop `retry` do Next 16), `global-error.tsx`, `not-found.tsx` e `(app)/not-found.tsx`.
- Testes de qualidade: `e2e/a11y.spec.ts` (axe sem problemas sérios/críticos + console sem erros/avisos/CSP, temas claro e escuro), `e2e/keyboard.spec.ts` (foco visível) e `e2e/pwa.spec.ts`. Página nova? Acrescente-a à lista do `a11y.spec.ts`.
- Lighthouse: o MCP falha no Windows (EPERM na pasta temporária); abra o Chromium do Playwright com `--remote-debugging-port` e rode `pnpm dlx lighthouse@12 <url> --port=<porta>` contra o build de produção.

## Uso sem internet e velocidade

- **Fila offline** (`src/lib/offline/`): `storage.ts` (IndexedDB: nomes para o formulário + lançamentos por enviar, nada além disso), `send.ts` (envio, usado pela página **e** pelo service worker: não importe nada pesado nem do servidor ali), `outbox.ts` (estado na página, `createOrWait`), `protocol.ts` (tipos). UI em `components/offline/`. O nome na interface é "aguardando internet", nunca "pendente" (que já significa "ainda não pago").
- Lançamento novo sempre leva `clientId` (UUID do aparelho); `createTransaction(userId, input, clientId)` grava o id em `client_request` na mesma transação e ignora repetições. Envio em lote: `POST /api/lancamentos`; dados do formulário: `GET /api/lancamentos` (`getTransactionFormData`, sem saldos).
- Só lançamento **novo** funciona sem internet. Toda outra Server Action chamada no cliente passa por `callAction(xAction(...))`: sem conexão vira erro amigável em vez de travar o botão, e depois de um sucesso atualiza os nomes guardados.
- A página `/offline` aparece no endereço que a pessoa abriu; o service worker guarda os scripts dela no cache `offline-page` (`offlineScripts`). Não use `next/dynamic` nela: um pedaço carregado depois não estaria no cache.
- `experimental.useOffline` do Next fica **desligado**: ele segura a ação até a rede voltar, e a fila precisa saber da falha na hora.
- **Velocidade:** `staleTimes` (30 s) + `<NavLink>` (carrega a página ao apontar/tocar). Alterou dados fora de uma Server Action? Chame `router.refresh()`. Leituras usadas por várias seções da mesma página usam `cache()` do React **só com argumentos primitivos** (objeto novo a cada chamada nunca acerta o cache; veja `getReport`).

## Hardening e deploy (Fase 10 em diante)

- Segurança: `docs/SECURITY.md` é o relatório vivo. Mudou algo de autenticação, autorização, cabeçalhos, logs ou dados pessoais? Atualize-o.
- `tests/integration/actions-guard.test.ts` percorre **todas** as Server Actions exportadas (sem sessão → recusa; entrada malformada → erro em pt-BR e nada gravado). Action sem entrada nenhuma? Acrescente-a a `NO_INPUT`. Arquivo novo em `server/actions/`? Acrescente-o a `MODULES`.
- Mensagens de validação: `lib/zod-messages.ts` (mapa global em pt-BR, carregado por `server/actions/result.ts` e `lib/zod-client-config.ts`). Nunca deixe texto padrão do Zod chegar à tela.
- Cobertura: `pnpm test:coverage` (precisa do Postgres do Docker), com limites em `vitest.config.mts`; o CI roda esse comando.
- Deploy: `docs/DEPLOY.md`. `vercel.json` (região `gru1`, `buildCommand: pnpm vercel-build`, cron) e `scripts/vercel-build.mjs` (migra em produção; previews só com `MIGRATE_ON_PREVIEW=1`). `drizzle.config.ts` prefere `DATABASE_URL_UNPOOLED`. Em produção, `lib/env.ts` exige HTTPS e `CRON_SECRET` (`productionConfigProblems`).
- E2E: para achar texto use papéis (`getByRole`) ou `getByText(...).filter({ visible: true })`. O streaming deixa cópias escondidas por um instante. Em fluxos de várias etapas, espere o título de cada etapa antes de clicar.

## Autenticação

- Better Auth em `src/server/auth/index.ts` (plugins: twoFactor, haveIBeenPwned, auditPlugin, nextCookies por último). Rota em `app/api/auth/[...all]`; cliente em `lib/auth-client.ts`.
- Páginas e actions protegidas: `requireSession()` (`server/auth/session.ts`). O `src/proxy.ts` só faz checagem otimista do cookie + CSP com nonce.
- Ações de segurança em `server/actions/security.ts`: sessão → rate limit → Zod → só recursos do usuário → auditoria (`recordAuditEvent`).
- E-mails: `sendEmail({ to, template, data })`; textos em `server/email/messages.ts`. `MAIL_TRANSPORT=console` mostra o link no terminal; `file` grava em `.mail-outbox/` (E2E).
- Testes de integração usam `meusaldo_test` e o E2E usa `meusaldo_e2e` (Postgres local na 5433), nunca o banco de desenvolvimento.
