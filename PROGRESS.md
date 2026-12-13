# Progresso do Meu Saldo

Especificação: [`docs/PROMPT.md`](docs/PROMPT.md). Convenções: [`CLAUDE.md`](CLAUDE.md).

## Fases

- [x] **Fase 0: Fundação** (2026-12-12)
- [x] **Fase 1: Autenticação e segurança base** (2026-12-12)
- [x] **Fase 2: Contas, categorias e onboarding** (2026-12-12)
- [x] **Fase 3: Transações** (2026-12-13)
- [x] **Fase 4: Cartões, faturas e parcelamento** (2026-12-13)
- [x] **Fase 5: Recorrências** (2026-12-13)
- [x] Fase 6: Orçamentos, metas e notificações
- [ ] Fase 7: Dashboard e relatórios
- [ ] Fase 8: Exportações
- [ ] Fase 9: PWA, polimento e acessibilidade
- [ ] Fase 10: Hardening, testes finais e deploy

### Fase 0: o que foi entregue

- Next.js 16.5 (App Router, Turbopack, typed routes), React 19.3, TypeScript strict (+ `noUncheckedIndexedAccess`), pnpm 11.
- Tailwind CSS v4 + shadcn/ui (base Radix, preset Nova) com tokens da identidade visual nos temas claro e escuro; `next-themes` sem flash (claro, escuro e sistema).
- Plus Jakarta Sans via `next/font`; utilidade `money` (tabular-nums).
- Logo em SVG (símbolo + nome), favicon SVG, Apple touch icon e ícones PWA 192/512/maskable gerados do mesmo desenho; `manifest.webmanifest`.
- Layout da área logada: sidebar recolhível (desktop, atalho Ctrl/Cmd+B), navegação inferior com "+" (mobile), topo com sino e menu do usuário (tema), link "Pular para o conteúdo", botão "Novo lançamento" e atalho `N`.
- Páginas placeholder com estados vazios para todas as seções; landing simples; tela "Mais" no mobile.
- Página `/design` (apenas em dev) com paleta, contraste ao vivo, tipografia e componentes nos dois temas.
- Validação de env com `@t3-oss/env-nextjs` (importada no `next.config.ts`: build falha se faltar variável); `.env.example` completo.
- Drizzle ORM + `pg`, migração inicial vazia, scripts `db:*`, `docker-compose.yml` opcional com Postgres 18.
- Vitest (unit + DOM), Playwright (desktop + mobile), ESLint + Prettier, Husky + lint-staged, GitHub Actions, Dependabot.

### Fase 1: o que foi entregue

- Better Auth 1.7 com Drizzle (tabelas `user`, `session`, `account`, `verification`, `two_factor`, IDs UUID v7) e `audit_log` (migração `0001`).
- Cadastro com nome, e-mail e senha (medidor de força, checagem de senha vazada), confirmação de e-mail obrigatória (link de 1 h, reenvio com espera de 60 s), login com e-mail/senha e com Google (se configurado), "esqueci minha senha" e redefinição (encerra todas as sessões e avisa por e-mail).
- Verificação em duas etapas: QR code gerado no servidor, chave manual, confirmação com código, 10 códigos de backup (copiar, baixar, imprimir), "confiar neste aparelho por 30 dias", regenerar códigos e desativar (com senha e aviso por e-mail).
- **Configurações > Segurança:** trocar senha (encerra outros aparelhos) ou criar senha (contas do Google), 2FA, aparelhos conectados (aparelho, local aproximado, "Este aparelho", encerrar um ou todos os outros) e histórico de segurança.
- Auditoria: login, falha de login (só para contas existentes), saída, troca/redefinição/criação de senha, 2FA ligado/desligado, códigos regenerados, sessões encerradas, e-mail confirmado. E-mail de alerta para acesso de aparelho novo.
- Rate limit (Upstash em produção, memória em dev) em login (5/min), cadastro, recuperação, reenvio, 2FA e ações de segurança.
- `src/proxy.ts`: CSP com nonce + redirecionamento otimista para `/entrar?next=...` (com proteção contra open redirect). Cabeçalhos HSTS, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, COOP.
- E-mails transacionais em pt-BR com React Email + Resend (fallback de console em dev).
- Menu do usuário com nome, e-mail, foto do Google e "Sair"; área logada exige sessão; estado da sidebar lembrado entre recargas.
- Testes: 153 unitários/componentes, 20 de integração com Postgres (fluxos de auth, 2FA, reset, isolamento entre usuários, actions), 18 E2E (cadastro → confirmação → login → 2FA → sair → login com 2FA; bloqueio por excesso de tentativas; reset de senha; cabeçalhos de segurança).

### Fase 2: o que foi entregue

- Tabelas `user_preferences`, `financial_account`, `category` e `credit_card` (migração `0002`), todas com `userId`, UUID v7, índices começando por `userId` e **chaves estrangeiras compostas** `(user_id, x_id)`: o próprio banco recusa vínculo com registro de outro usuário.
- No cadastro, preferências e as categorias padrão da spec 6.7 (13 de despesa com subcategorias, 6 de receita) são criadas automaticamente; se faltar, são recriadas na primeira visita.
- **Contas:** criar, editar, arquivar/restaurar e excluir (com confirmação), saldo inicial positivo ou negativo, ícone, cor, "somar no saldo total" e total no topo. O card "Saldo total" do Início já usa esse valor.
- **Categorias:** abas Despesas/Receitas, subcategorias, ícone (≈80) e cor (12) com prévia, tipo de gasto (essencial, estilo de vida, poupança), reordenar (setas, acessíveis por teclado), arquivar/restaurar, mesclar e excluir.
- **Onboarding em 6 passos** (`/onboarding`): nome, primeira conta com saldo atual, cartão (opcional), revisão das categorias, renda mensal com sugestão 50/30/20 e instruções de instalação do app (iPhone, Android e computador). Todo passo pode ser pulado; o progresso fica salvo e a área logada leva ao onboarding até ele ser concluído ou pulado.
- **Configurações > Perfil:** nome, foto do Google e troca de e-mail em dois passos (confirma no e-mail atual, depois no novo), com registro no histórico de segurança.
- **Configurações > Preferências:** tema (salvo na conta e aplicado em aparelhos novos), fuso horário (lista do Brasil primeiro) e primeiro dia da semana.
- Campo de dinheiro com máscara brasileira (digitar 1234 mostra R$ 12,34), botão de sinal acessível e cálculo que não depende da posição do cursor.
- Testes: 186 unitários/componentes, 48 de integração (padrões no cadastro, regras de contas e categorias, mesclar/reordenar/arquivar, onboarding, perfil, troca de e-mail e **isolamento entre usuários** nas funções de dados, nas Server Actions e no próprio banco), 24 E2E (onboarding completo até `/inicio`, contas e categorias no desktop e no celular).

### Fase 3: o que foi entregue

- Tabela `transaction` (migração `0003`, com a extensão `unaccent`): valor sempre positivo em centavos, `direction` (entrada/saída), `date` e `reportDate`, situação paga/pendente, etiquetas, observações e exclusão reversível (`deletedAt`). Restrições no banco: conta **ou** cartão, transferência sem categoria, FKs compostas por usuário.
- **Saldos (spec 6.2):** saldo da conta = inicial + receitas pagas − despesas pagas ± transferências pagas; previsto = atual + pendentes até o fim do mês; total soma só contas ativas marcadas "somar no total". Transferência nunca conta como receita/despesa.
- **Lançamento rápido** ("+" no celular, botão na barra lateral, tecla `N`): valor já focado, conta e data preenchidas (última conta usada). Despesa em 3 interações depois de abrir: valor → categoria → Salvar. Abas Despesa/Receita/Transferência, grade de categorias com subcategoria opcional, descrição com autocompletar que sugere a categoria usada antes, atalhos "Hoje"/"Ontem", pago/pendente (data futura vira pendente), observações e etiquetas. O mesmo formulário edita e exclui.
- **Transações** (`/transacoes`): lista agrupada por dia com saldo do dia, filtros no endereço (mês, período, tipo, contas, categorias com subcategorias, situação, faixa de valor, etiqueta, busca sem acento), totais do filtro, seleção com ações em lote (marcar como pago, mudar categoria, excluir) e "Carregar mais" por cursor.
- Excluir mostra "Desfazer" (8 s); criar também ("Desfazer" apaga o que acabou de ser lançado).
- **Contas:** saldo atual e previsto em cada conta, total atual e previsto, botão "Transferir" e "Ver lançamentos" (lista filtrada pela conta). Conta com lançamentos só pode ser arquivada.
- **Início:** saldo total, receitas, despesas e resultado do mês, saldo previsto e últimas 5 transações.
- **Categorias:** excluir uma categoria usada pede para qual categoria levar os lançamentos; mesclar também leva os lançamentos.
- Testes: 207 unitários/componentes (datas, `parseBRL`, parcelas com centavos na 1ª, filtros da URL ida e volta, validações), 69 de integração (saldos conferidos com conta feita à mão, transferências, troca de tipo, desfazer/purga, filtros, paginação sem repetir, **isolamento entre usuários** em dados, actions e banco) e 30 E2E (lançar despesa e ver no Início; filtros sobrevivem à recarga; editar; excluir e desfazer; transferência entre contas), no desktop e no celular.

### Fase 4: o que foi entregue

- Tabela `card_invoice` (migração `0004`), única por cartão e mês, e colunas `invoiceId`, `installmentGroupId`, `installmentNumber` e `installmentTotal` em `transaction`. O banco garante: linha de cartão sempre aponta para uma fatura **do mesmo cartão e do mesmo usuário**; parcelas numeradas de 1 a N (2 ≤ N ≤ 48).
- **Calendário da fatura** (`lib/invoice.ts`, puro e testado): compra antes do dia de fechamento entra na fatura que fecha no mês; no dia ou depois, na seguinte; dia 31 em mês curto = último dia; virada de ano; vencimento no mesmo mês (fecha 3, vence 10) ou no seguinte (fecha 25, vence 5).
- **Compra no cartão** pelo lançamento rápido ("Pagou com" lista contas e cartões): à vista ou em até 48x, com prévia "3x de R$ 100,00" e a fatura/vencimento da 1ª parcela. Centavos que sobram vão para a 1ª parcela; cada parcela cai na fatura seguinte, com a data um mês depois. `reportDate` = vencimento da fatura.
- Editar ou excluir uma parcela pergunta "só esta", "esta e as próximas" ou "todas".
- **Cartões** (`/cartoes`): fatura atual com situação (aberta/fechada/paga), datas, aviso de fatura fechada com saldo a pagar, barra de limite usado/disponível, criar/editar/arquivar/excluir.
- **Fatura** (`/cartoes/[id]?fatura=AAAA-MM`): navegação entre faturas, total, pago e falta pagar, compras e pagamentos, **Pagar fatura** (total ou parcial, várias vezes) com "Desfazer". O pagamento é uma transferência conta → cartão: tira da conta, não conta como despesa.
- Filtro **Cartões** na lista de transações (`cartao` na URL); a linha mostra o cartão e "(2/3)".
- **Cron diário** `/api/cron/daily` (Vercel Cron, `vercel.json`, protegido por `CRON_SECRET` com comparação em tempo constante): fecha as faturas no dia do fechamento, no fuso de cada usuário. Idempotente.
- Testes: 218 unitários/componentes (calendário da fatura com bordas, cron), 84 de integração (aceite: R$ 100 em 3x no dia do fechamento cai nas 3 faturas seguintes; pagar reduz a conta; pagamento parcial; limite; escopo das parcelas; troca conta ↔ cartão; cron no fuso do usuário; **isolamento** de cartões, faturas e pagamentos em dados, actions e banco) e 32 E2E (compra parcelada → pagar fatura, desktop e celular).

### Fase 5: o que foi entregue

- Tabela `recurring_rule` (migração `0005`) e coluna `recurringRuleId` em `transaction`, com **restrição única `(recurringRuleId, date)`** (idempotência, spec 6.4) e FKs compostas por usuário.
- **Calendário puro** (`lib/recurrence.ts`, testado): semanal, mensal e anual, "a cada N"; cada ocorrência é calculada a partir da data inicial, então **aluguel no dia 31 cai em 28/02 e volta para 31/03**; 29/02 em anos não bissextos = 28/02. Texto amigável ("Todo mês, dia 31", "Toda semana, aos domingos") e média mensal.
- **"Repetir" no lançamento rápido** (despesa na conta ou no cartão, receita): toda semana, a cada 2 semanas, todo mês, a cada 2/3/6 meses, todo ano; "até quando" opcional; "marcar os próximos como pagos sozinhos". O lançamento é a 1ª ocorrência; se a data é no passado, as que já venceram entram na hora. "Desfazer" remove tudo e encerra a regra.
- **Geração:** o cron diário (`/api/cron/daily`) cria as ocorrências cuja data chegou, no fuso de cada usuário, como **pendentes** (ou pagas, se pedido; no cartão, sempre na fatura certa). As telas com dinheiro também colocam em dia ao abrir (`syncRecurrences`), então nada depende do cron ter rodado. Rodar duas vezes (ou ao mesmo tempo) não duplica: regra travada durante a geração + restrição única.
- **Editar/excluir uma ocorrência** pergunta "só esta", "esta e as próximas" ou "todas as futuras"; a linha mostra o ícone de recorrente.
- **Tela Recorrentes** (`/recorrentes`): gastos e receitas fixos por mês (média), lista com próxima data, valor e frequência, próximos 30 dias, editar, pausar/retomar, encerrar e excluir; encerradas num grupo à parte.
- Contas, cartões e categorias usados por uma regra: excluir conta/cartão é bloqueado com explicação; mesclar/excluir categoria leva as regras junto.
- Testes: 223 unitários/componentes (calendário com dia 31, bissexto, "a cada N", fim, textos, média), 99 de integração (aceite: cron duas vezes e em paralelo não duplica; aluguel dia 31 em fevereiro; escopos de edição e exclusão; desfazer reabre a regra; pausar, encerrar, editar a regra; totais; **isolamento** em dados, actions e banco) e 34 E2E (repetir semanal → editar "esta e as próximas" → pausar → encerrar, desktop e celular).

### Fase 6: o que foi entregue

- Tabelas `budget`, `goal`, `goal_contribution` e `notification` (migração `0006`), todas com FKs compostas por usuário; orçamento único por (usuário, categoria, mês) e notificação única por (usuário, chave de dedupe).
- **Orçamentos** (`/orcamentos?mes=AAAA-MM`): valor mensal por categoria principal (as subcategorias somam nela); orçado × gasto × restante com barra verde/âmbar/vermelha **e** porcentagem em texto; total do mês; "Pode gastar R$ X por dia" = (orçado − gasto) ÷ dias que faltam (contando hoje); navegação entre meses; "Copiar do mês anterior" e "Sugerir pela média" dos últimos 3 meses; lista "Sem orçamento" com "Definir"; cartão **50/30/20** com a renda informada no onboarding.
- **Alertas de orçamento:** ao passar de 80% e de 100%, uma notificação por limite por mês, verificada depois de cada mudança em lançamentos (criar, editar, excluir, desfazer, status, recategorizar) e quando o cron lança recorrências.
- **Metas** (`/metas`): cartões com ícone, anel de progresso, guardado/alvo, data-alvo, "Para chegar lá, guarde R$ X por mês" (restante ÷ meses que faltam, contando o atual); guardar e retirar, histórico com exclusão de registro; editar, arquivar/restaurar e excluir. Ao chegar a 100%: status "Concluída", **confete curto** (nada se mexe com "reduzir movimento") e notificação.
- **Notificações** (`/notificacoes` e sino com contador): orçamento, fatura vencendo em até 3 dias (cron diário + ao abrir o app) e meta concluída; abrir uma marca como lida e leva para a tela certa; "Marcar todas como lidas".
- Testes: 229 unitários/componentes (porcentagens, níveis, dias restantes, "pode gastar por dia", sugestão arredondada, 50/30/20, plano mensal da meta), 111 de integração (aceite: **passar de 80% gera exatamente uma notificação no mês**, mesmo excluindo e desfazendo; 100% à parte; pular direto para 100%; meses passados ignorados; copiar/sugerir sem sobrescrever; mesclar categoria leva o orçamento; metas, retirada acima do guardado, concluída uma vez só; fatura vencendo idempotente e não avisa se paga; **isolamento** em dados, actions e banco) e 38 E2E (criar orçamento → passar de 80% → sino com 1 → notificação leva ao orçamento; meta guardada até concluir → retirar → histórico), no desktop e no celular.

## Decisões

| Data       | Decisão                                                                                                                                                                                                                                           | Motivo                                                                                                                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-12 | Driver `pg` (node-postgres) + `attachDatabasePool` da Vercel, em vez do driver HTTP do Neon                                                                                                                                                       | Suporta transações interativas (parcelas, faturas), funciona com Neon, Postgres local e CI; é o caminho recomendado para Vercel Fluid compute.                                                                                                    |
| 2026-12-12 | Cache Components + Partial Prefetching ligados (padrão do Next 16.5)                                                                                                                                                                              | Serão o padrão na próxima major. Exige `<Suspense>` em volta de dados de sessão.                                                                                                                                                                  |
| 2026-12-12 | Token "accent" da spec (âmbar) virou `highlight`; o `accent` do shadcn continua neutro                                                                                                                                                            | Os componentes shadcn usam `accent` como cor de hover em menus; âmbar ali ficaria estranho.                                                                                                                                                       |
| 2026-12-12 | Ajustes de contraste (validados por teste): `warning` claro `#B7791F` → `#94600F` (texto 5,3:1); novo `primary-soft-foreground` `#0E6B4D` claro (5,7:1 sobre `primary-soft`); borda de campo `--input` `#838D88` claro e `#67736D` escuro (≥ 3:1) | `#B7791F` dava 3,6:1 (abaixo de 4,5:1 para texto); `primary` sobre `primary-soft` dava 4,3:1; borda `#E4E7E3` não atinge 3:1 para controles (WCAG 1.4.11). `border` segue como na spec para divisores.                                            |
| 2026-12-12 | 12 cores de categoria como variáveis `--cat-1..12` com versões por tema; categorias guardam a chave                                                                                                                                               | Contraste ≥ 4,5:1 nos dois temas e distância perceptual ΔE ≥ 15 entre elas, testados.                                                                                                                                                             |
| 2026-12-12 | Botões e campos com 40px de altura padrão (shadcn vem com 32px)                                                                                                                                                                                   | Alvos de toque confortáveis para público amplo.                                                                                                                                                                                                   |
| 2026-12-12 | `SidebarInset` renderiza `<div>` (shadcn usa `<main>`) e textos do shadcn traduzidos                                                                                                                                                              | Evita `<main>` aninhado (achado pelo E2E) e garante interface 100% em português.                                                                                                                                                                  |
| 2026-12-12 | Prettier sem ponto e vírgula, aspas duplas, 100 colunas, plugin Tailwind                                                                                                                                                                          | Consistente com o código gerado pelo shadcn.                                                                                                                                                                                                      |
| 2026-12-12 | Variáveis das fases futuras ficam opcionais no schema de env e passam a obrigatórias na fase em que forem usadas                                                                                                                                  | Permite rodar o projeto agora só com `DATABASE_URL`.                                                                                                                                                                                              |
| 2026-12-12 | E2E roda contra `next start` na porta 3100 (build de produção)                                                                                                                                                                                    | Mais próximo do ambiente real e permite testar que `/design` some em produção.                                                                                                                                                                    |
| 2026-12-12 | Cache Components e Partial Prefetching **desligados** (revoga a decisão da Fase 0)                                                                                                                                                                | A spec exige CSP com nonce; a documentação do Next 16.5 diz que nonce exige renderização dinâmica e é incompatível com PPR/Cache Components. Custo: páginas sem pré-renderização estática (o app é quase todo logado, então o impacto é pequeno). |
| 2026-12-12 | CSP: `script-src` com nonce + `strict-dynamic`; `style-src 'unsafe-inline'`                                                                                                                                                                       | Radix e a sidebar usam atributos `style` inline, que não aceitam nonce. Scripts (o vetor que importa) ficam restritos ao nonce.                                                                                                                   |
| 2026-12-12 | 2FA protege só o login por e-mail e senha; login com Google não pede o código                                                                                                                                                                     | O Better Auth 1.7 não tem opção suportada para exigir 2FA após OAuth (só hooks customizados). Explicado na tela de segurança e no README; a conta Google tem a própria verificação.                                                               |
| 2026-12-12 | Proteção contra "pré-sequestro" de conta                                                                                                                                                                                                          | Se alguém cadastrou o e-mail com senha e não confirmou, e o dono entra com o Google, a senha não confirmada e as sessões são apagadas antes de vincular.                                                                                          |
| 2026-12-12 | Auditoria de login em plugin próprio registrado depois do `twoFactor`                                                                                                                                                                             | Hooks `after` do usuário rodam antes dos plugins; o 2FA apaga a sessão provisória. No plugin, só a sessão final (após o código) gera o evento.                                                                                                    |
| 2026-12-12 | Falha de login só é auditada para e-mails que existem; mensagem sempre genérica                                                                                                                                                                   | Não cria lixo no banco para e-mails aleatórios e não revela quem tem conta (cadastro e "esqueci a senha" também respondem igual).                                                                                                                 |
| 2026-12-12 | E-mail: transporte `resend` / `console` / `file`; produção falha fechado sem Resend                                                                                                                                                               | Permite desenvolver e testar sem provedor, sem risco de produção "engolir" e-mails.                                                                                                                                                               |
| 2026-12-12 | Rate limit: Upstash (sliding window) em produção, memória em dev/teste; produção falha fechado sem Upstash                                                                                                                                        | Na Vercel a memória não é compartilhada entre instâncias.                                                                                                                                                                                         |
| 2026-12-12 | `getSession` monta o cabeçalho de cookie a partir de `cookies()`                                                                                                                                                                                  | Achado pelo E2E: ativar 2FA ou trocar a senha troca a sessão; a re-renderização na mesma Server Action lia o token antigo de `headers()` e jogava o usuário para fora.                                                                            |
| 2026-12-12 | Postgres local na porta **5433** e bancos separados para testes (`meusaldo_test`, `meusaldo_e2e`)                                                                                                                                                 | A 5432 já estava ocupada por outro projeto; testes nunca tocam no banco de desenvolvimento (Neon).                                                                                                                                                |
| 2026-12-12 | Medidor de força de senha próprio (heurística pequena) em vez do zxcvbn                                                                                                                                                                           | Evita ~800 KB no bundle; a proteção real é o tamanho mínimo + Have I Been Pwned no servidor.                                                                                                                                                      |

| 2026-12-12 | Tabela de cartões criada já na Fase 2 (só cadastro; faturas e telas na Fase 4) | O passo 3 do onboarding precisa salvar o cartão. |
| 2026-12-12 | `user_preferences` ganhou `onboardingStep` e `monthlyIncomeCents`; contas e cartões ganharam `sortOrder` | Retomar o onboarding de onde parou; renda para a sugestão 50/30/20 e futuros orçamentos; ordem estável nas listas. |
| 2026-12-12 | Chaves estrangeiras compostas `(user_id, id)` entre tabelas de domínio | Defesa em profundidade: mesmo com um bug na aplicação, o banco não aceita apontar para dado de outro usuário. |
| 2026-12-12 | O tipo da categoria (despesa/receita) não muda depois de criada; subcategoria tem um nível só | Evita relatórios incoerentes (spec 6.7 fala em categoria e subcategoria). |
| 2026-12-12 | Nome único (sem diferenciar maiúsculas) entre categorias ativas do mesmo nível, checado na aplicação | Arquivadas podem repetir nome; restaurar checa de novo. |
| 2026-12-12 | Arquivar uma categoria principal arquiva as subcategorias; mesclar leva as subcategorias junto (ou junta com a de mesmo nome no destino) | Comportamento previsível e sem categorias órfãs. |
| 2026-12-12 | Excluir categoria apaga as subcategorias (com confirmação). A partir da Fase 3, excluir com transações vai exigir escolher o destino | Ainda não existem transações; o ponto de extensão `reassignCategoryReferences` já está no lugar. |
| 2026-12-12 | Desmarcar categorias no onboarding **arquiva** (não exclui) | Dá para voltar atrás em Categorias > arquivadas. |
| 2026-12-12 | Pular a configuração conta como concluída | A spec pede que todo passo seja opcional; a pessoa não fica presa no onboarding. |
| 2026-12-12 | Foto de perfil: só a do Google por enquanto; upload próprio fica para depois | Upload exige armazenamento de arquivos (Vercel Blob), fora do escopo desta fase. |
| 2026-12-12 | Troca de e-mail no fluxo de dois passos do Better Auth (link no e-mail atual, depois no novo) | Impede que quem pegou uma sessão aberta troque o e-mail da conta sem acesso à caixa de entrada. |
| 2026-12-12 | Tema salvo no navegador (sem flash) e também na conta; a conta só vale em aparelho que nunca escolheu tema | Evita piscar a tela e mantém a escolha entre aparelhos. |
| 2026-12-12 | `Select` do shadcn com 40px de altura; `<fieldset>` sempre com `min-w-0` | Alvo de toque consistente; achado no E2E mobile: `fieldset` não encolhe por padrão e empurrava a página para os lados. |
| 2026-12-12 | Diálogos e gavetas com rolagem interna | Achado no E2E: em telas baixas o botão de salvar ficava fora de alcance. |
| 2026-12-13 | Transferência = duas linhas (saída e entrada) com o mesmo `transferGroupId` e a coluna `direction` | Saldo por conta vira uma soma simples; sem filtro de conta a lista mostra uma linha só (a de saída); filtrando por conta aparece a ponta daquela conta com + ou −. |
| 2026-12-13 | Excluir não pede confirmação: some na hora com "Desfazer"; a linha fica guardada 1 dia e depois é apagada de vez | A spec pede "Desfazer"; um diálogo a mais atrapalha o uso diário. A purga roda junto com a próxima exclusão, sem cron. |
| 2026-12-13 | Período padrão da lista é o mês atual (no fuso do usuário) | É o recorte que a pessoa mais consulta; "Todo o período" fica a um clique. |
| 2026-12-13 | "Extrato" da conta é a lista de transações filtrada pela conta | Uma tela só, com os mesmos filtros e ações. |
| 2026-12-13 | Descrição opcional; sem descrição a linha mostra o nome da categoria | Mantém o lançamento em 3 interações. |
| 2026-12-13 | Busca sem acento com a extensão `unaccent` do Postgres | "cafe" encontra "Café"; disponível no Neon e no Postgres local. |
| 2026-12-13 | Cartão, parcelamento e "repetir" ficam fora do formulário nesta fase | Dependem das faturas (Fase 4) e das regras recorrentes (Fase 5); o modelo já aceita `creditCardId` e `reportDate`. |
| 2026-12-13 | **Fatura leva o nome do mês do vencimento** (decidido pelo dono) | Como os bancos mostram; bate com o `reportDate`. Fecha 25/03 e vence 05/04 = "Fatura de abril". |
| 2026-12-13 | **Vários pagamentos por fatura** (decidido pelo dono); sem `paymentTransactionId` | Cada pagamento é uma transferência ligada à fatura; a fatura fica paga quando os pagamentos cobrem o total. Permite pagar em partes. |
| 2026-12-13 | Totais da fatura não são guardados: soma das compras e dos pagamentos ativos | Nunca ficam desatualizados (excluir, desfazer, editar). O `status` guardado é recalculado a cada mudança e pelo cron. |
| 2026-12-13 | Limite disponível = limite − o que falta pagar em todas as faturas (abertas, fechadas e futuras) | Spec 6.3; pagamento parcial libera limite na hora. |
| 2026-12-13 | Mudar o dia de fechamento/vencimento só vale para faturas novas | As existentes já podem estar fechadas ou pagas. |
| 2026-12-13 | Compra no cartão é sempre "paga" (sem pago/pendente) e só despesa | Quem quita é a fatura. Estorno no cartão fica para depois. |
| 2026-12-13 | Parcelas: data um mês depois a cada parcela; editar "esta e as próximas/todas" aplica valor (de cada parcela), descrição, categoria, observações e etiquetas; a data só muda na parcela editada; cartão e número de parcelas não mudam (exclua e lance de novo) | Evita recalcular faturas de forma surpreendente. |
| 2026-12-13 | Pagamento de fatura não é editável no formulário comum, só excluível | Pagar de novo na tela do cartão mantém as checagens (valor máximo, fatura certa). |
| 2026-12-13 | Pagamento acima do que falta é recusado; a checagem trava a fatura (`FOR UPDATE`) | Dois pagamentos ao mesmo tempo não passam juntos. |
| 2026-12-13 | E-mail em arquivo (E2E) gravado de forma atômica (arquivo temporário + rename) | Achado no E2E: com mais testes em paralelo, o teste às vezes lia o e-mail pela metade. |
| 2026-12-13 | Regra recorrente = modelo + calendário; ocorrências são lançamentos comuns criados na data (não antes) | Saldo e relatórios só contam o que já chegou; as futuras aparecem calculadas em "Próximos 30 dias". |
| 2026-12-13 | Ocorrências calculadas sempre a partir da data inicial (n-ésima), nunca da anterior | Evita que o dia 31 "escorregue" para 28 depois de fevereiro. |
| 2026-12-13 | Geração também ao abrir as telas com dinheiro, além do cron | Funciona sem o cron (desenvolvimento, atraso da Vercel); é idempotente. |
| 2026-12-13 | Escopos numa ocorrência: "esta e as próximas" = esta, as seguintes já lançadas e a regra; "todas as futuras" = isso **mais as pendentes de antes**; as já pagas antes dela nunca mudam. A data muda só na ocorrência editada; tipo e parcelamento não mudam | Pagas são histórico; pendentes ainda são "contas a vir". Para mudar o calendário, edite a regra na tela Recorrentes. |
| 2026-12-13 | Excluir "esta e as próximas"/"todas as futuras" encerra a regra (coluna `endedOn`, separada do "até quando"); "Desfazer" reabre | Guardar o encerramento à parte deixa o desfazer exato, sem perder a data final escolhida. |
| 2026-12-13 | Editar a regra muda só os próximos lançamentos; mudar a frequência ou a próxima data recomeça o calendário nessa data | Os já lançados se editam pela lista de transações, com escopo. |
| 2026-12-13 | Pausar não cria nada; retomar segue de hoje em diante (o período pausado é pulado) | É o que se espera de "pausar uma assinatura". |
| 2026-12-13 | Excluir uma regra mantém os lançamentos que ela criou (só perdem o vínculo) | Histórico de dinheiro nunca some sem o usuário pedir. |
| 2026-12-13 | Conta ou cartão usado por uma regra não pode ser excluído | A regra criaria lançamentos sem destino; troque a conta na regra ou exclua a regra antes. |
| 2026-12-13 | Até 400 ocorrências por regra a cada execução | Uma regra semanal começando anos atrás termina de se pôr em dia nas execuções seguintes, sem travar o cron. |
| 2026-12-13 | Um cron só (`/api/cron/daily`) para todas as tarefas diárias | O plano gratuito da Vercel limita o número de crons; recorrências (Fase 5) entram no mesmo. |
| 2026-12-13 | Orçamento usa `reportDate` (compra no cartão conta no mês do vencimento da fatura) e lançamentos pendentes contam como gasto | Mesmo critério dos relatórios; pendente é gasto já comprometido. |
| 2026-12-13 | Orçamento só em categoria principal de despesa; subcategorias somam nela | Evita contar o mesmo gasto duas vezes. Ao virar subcategoria ou ser mesclada, o orçamento vai (somado) para a principal. |
| 2026-12-13 | Um alerta por limite (80% e 100%) por categoria e mês, com chave única no banco; se o de 100% já saiu, o de 80% não sai depois | "Exatamente uma notificação" (spec), mesmo voltando abaixo de 80% e subindo de novo. |
| 2026-12-13 | Alertas só para o mês atual e os futuros; checagem nunca faz a ação falhar | Avisar sobre um mês fechado não ajuda; o lançamento do usuário vale mais que o alerta. |
| 2026-12-13 | "Sugerir pela média": média dos 3 meses anteriores (contando meses sem gasto), arredondada para cima em R$ 10; copiar e sugerir nunca sobrescrevem orçamentos já definidos | Valores redondos são mais fáceis de ajustar; nada que o usuário digitou some. |
| 2026-12-13 | Aportes de meta **não** são lançamentos; a conta da meta é só informativa | Guardar dinheiro numa meta não muda saldo (o dinheiro continua na conta); evita duplicar transferências. |
| 2026-12-13 | Meta concluída volta a "em andamento" se uma retirada ou novo alvo deixar abaixo de 100%; a notificação de conclusão sai uma vez só por meta | Status sempre reflete o valor; sem spam ao oscilar. |
| 2026-12-13 | Fatura vencendo: avisa quando faltam até 3 dias e ainda há valor a pagar; uma por fatura | Tempo para pagar sem virar ruído. |
| 2026-12-13 | Notificações não podem ser apagadas, só marcadas como lidas | A chave de dedupe depende da linha existir; apagar faria o alerta voltar. |

## Pendências

- [ ] **Dono do projeto (antes de produção):** criar conta no **Resend** e verificar um domínio (`RESEND_API_KEY`, `EMAIL_FROM`). Sem isso, em desenvolvimento os links aparecem no terminal.
- [x] Banco **Upstash Redis** criado e conectado em desenvolvimento (2026-12-13). **Antes de produção:** cadastrar as mesmas variáveis na Vercel (de preferência um banco separado para produção).
- [ ] **Dono do projeto (antes de produção):** gerar um `CRON_SECRET` (ex.: `openssl rand -hex 32`) e cadastrar na Vercel.
- [ ] **Dono do projeto:** no Google Cloud, cadastrar as URIs de produção quando houver domínio e publicar a tela de consentimento.
- [ ] Upload de foto de perfil (depende de Vercel Blob).
- [ ] Seed de demonstração para desenvolvimento (usuário com contas, categorias e transações de exemplo).
- [x] Usar a renda do onboarding como ponto de partida dos orçamentos (Fase 6: cartão 50/30/20 na tela de Orçamentos).
- [ ] Revisar a política de `style-src 'unsafe-inline'` se o Radix passar a aceitar nonce em estilos.

- [x] Repositório no GitHub criado (`origin`, 2026-12-13).
- [ ] Início: "faturas abertas" e "próximas contas" (Fase 7).
- [ ] Saudação por horário ("Boa noite, Ana") e seletor de mês no Início (Fase 7, depende do fuso do usuário).
- [ ] `pnpm audit`: 1 vulnerabilidade moderada (esbuild antigo dentro do `drizzle-kit`, só em desenvolvimento; nenhuma alta/crítica). Reavaliar quando o drizzle-kit atualizar.
- [ ] Na página `/design`, o painel claro herda alguns estilos `dark:` quando o app está no tema escuro (limitação do seletor `.dark *`; só afeta essa página de dev).
