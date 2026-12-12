# Meu Saldo: especificação completa e plano de desenvolvimento

> **Para o Claude Code:** este documento é a fonte de verdade do projeto. Leia-o inteiro antes de escrever qualquer código. O desenvolvimento é dividido em **fases** (seção 12). Execute **uma fase por vez**, na ordem, e pare ao final de cada uma para eu revisar.

---

## 0. Como você deve trabalhar

1. **Uma fase por vez.** Ao terminar uma fase, rode lint, typecheck, testes e build. Faça um commit com mensagem descritiva (ex.: `feat(fase-3): CRUD de transações`), atualize o `PROGRESS.md` e me apresente um resumo: o que foi feito, como testar manualmente, pendências e decisões tomadas.
2. **Planeje antes de codar.** No início de cada fase, mostre um plano curto (arquivos a criar ou alterar, migrações, riscos) e só então implemente.
3. **Versões atuais.** Use as versões estáveis mais recentes de cada biblioteca. Antes de configurar algo cuja API muda com frequência (Next.js, Better Auth, Tailwind, Serwist, Drizzle), consulte a documentação oficial da versão instalada em vez de confiar na memória.
4. **Idioma.** Código, nomes de variáveis, commits e comentários técnicos em **inglês**. Toda a interface, mensagens de erro, e-mails e relatórios em **português do Brasil**.
5. **Dúvidas.** Se uma regra deste documento for ambígua ou conflitar com uma limitação técnica, pergunte antes de decidir algo difícil de reverter (modelo de dados, autenticação). Para decisões pequenas, decida, registre no `PROGRESS.md` em "Decisões" e siga.
6. **Não pule etapas.** Não marque nada como concluído com testes falhando, `any` sem justificativa ou TODOs em fluxos críticos (dinheiro, autenticação, autorização).
7. **Arquivos de apoio.** Na Fase 0, crie:
   - `CLAUDE.md`: convenções do projeto, comandos, estrutura de pastas e regras de negócio essenciais (resumo deste documento);
   - `PROGRESS.md`: checklist das fases, decisões tomadas e pendências;
   - `docs/PROMPT.md`: cópia deste documento.

---

## 1. Visão do produto

**Meu Saldo** é um sistema web de gestão financeira pessoal, multiusuário, que roda no navegador e pode ser instalado no celular como app (PWA).

**Objetivo:** ajudar qualquer pessoa, mesmo sem familiaridade com finanças ou tecnologia, a:
- registrar receitas e despesas em segundos;
- entender para onde vai o dinheiro;
- planejar o mês com orçamentos por categoria;
- controlar cartões de crédito, faturas e parcelamentos;
- poupar com metas claras;
- receber relatórios mensais com insights práticos e exportáveis em PDF.

**Referências de mercado** (inspiração de conceitos, não de identidade visual): YNAB e Monarch Money (orçamento e metas), Mobills e Organizze (realidade brasileira: cartão, fatura, parcelamento), Copilot Money (dashboard limpo e insights). Não copie marca, textos, ícones ou layouts dessas ferramentas.

**Público:** adultos brasileiros de qualquer idade e nível de escolaridade. Moeda padrão: Real (BRL). Fuso padrão: `America/Sao_Paulo`, configurável por usuário.

---

## 2. Princípios de UX

- **Simples primeiro.** Telas com poucas decisões, linguagem do dia a dia ("Quanto você gastou?", não "Valor do débito"). Evite jargões contábeis.
- **Lançamento rápido.** Registrar uma despesa deve levar no máximo 3 toques ou cliques a partir de qualquer tela: botão "+" flutuante no celular e atalho de teclado `N` no desktop, abrindo um formulário com foco no campo de valor.
- **Mobile-first e responsivo.** No celular, navegação inferior (Início, Transações, botão "+", Relatórios, Mais). No desktop, barra lateral recolhível.
- **Estados vazios que ensinam.** Toda lista vazia mostra uma frase amigável, um ícone e o botão da ação principal.
- **Feedback imediato.** Atualização otimista, toasts com "Desfazer" após excluir, skeletons durante carregamento e nada de tela branca.
- **Prevenção de erros.** Confirmação em ações destrutivas, validação em tempo real e máscara de moeda brasileira no campo de valor (digitar `1234` vira `R$ 12,34`).
- **Acessibilidade WCAG 2.2 AA.** Contraste mínimo 4.5:1 para texto, navegação completa por teclado, foco visível, `aria-labels`, respeito a `prefers-reduced-motion`, e cor nunca como único indicador (valores negativos também têm sinal "−" e ícone).
- **Onboarding guiado** no primeiro acesso (seção 7.2).
- **Tom de voz:** amigável, positivo, nunca culpabilizador. Exemplo: "Você já usou 85% do orçamento de Restaurantes. Ainda faltam 9 dias no mês."

---

## 3. Identidade visual

Tenho liberdade para a identidade, então siga esta direção (pode ajustar tons para garantir contraste AA e me mostrar o resultado):

**Conceito:** calma, confiança e crescimento. Verde-esmeralda como cor da marca (dinheiro saudável, crescimento), com um âmbar quente como destaque para metas e conquistas. Visual limpo, arejado, com cantos arredondados e sombras suaves.

**Paleta (tokens CSS, via variáveis no Tailwind v4 e shadcn/ui):**

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `primary` | `#12805C` | `#34C38F` | Marca, botões principais, links |
| `primary-soft` | `#E6F4EE` | `#12352A` | Fundos de destaque, badges |
| `accent` | `#F2A93B` | `#F5B95A` | Metas, conquistas, destaques (apenas fundo/ícone; texto sobre ele deve ser escuro) |
| `positive` | `#15803D` | `#4ADE80` | Receitas, valores positivos |
| `negative` | `#C93C3C` | `#F87171` | Despesas, valores negativos, erros |
| `warning` | `#B7791F` | `#FBBF24` | Alertas de orçamento |
| `background` | `#F7F8F6` | `#0E1412` | Fundo da aplicação |
| `surface` | `#FFFFFF` | `#161E1B` | Cards, modais |
| `border` | `#E4E7E3` | `#26302C` | Bordas, divisores |
| `text` | `#17201C` | `#EEF2EF` | Texto principal |
| `text-muted` | `#5B6660` | `#9AA6A0` | Texto secundário |

**Cores de categoria:** um conjunto de 12 cores harmônicas, distinguíveis entre si e com bom contraste nos dois temas, para categorias e gráficos. Gere a paleta e valide o contraste.

**Tipografia:** `Plus Jakarta Sans` via `next/font` (títulos 600–700, texto 400–500). Valores monetários sempre com `font-variant-numeric: tabular-nums` para alinhar colunas.

**Forma e movimento:** raio de 12px em cards e 8px em inputs/botões; sombras sutis; ícones `lucide-react`; animações curtas (150–250ms) com `motion`, desativadas com `prefers-reduced-motion`.

**Logo:** crie um logotipo simples em SVG: um símbolo (quadrado arredondado verde com uma seta/linha ascendente ou um "S" estilizado) mais o nome "Meu Saldo". Gere também os ícones do PWA (192, 512, maskable) e o favicon a partir dele.

**Temas:** claro, escuro e "seguir o sistema", com `next-themes`, sem flash ao carregar.

---

## 4. Stack técnica

| Camada | Escolha | Observações |
|---|---|---|
| Framework | **Next.js 16 (App Router)** + React 19 + TypeScript (`strict`) | Server Components por padrão; Server Actions para mutações |
| Estilo/UI | **Tailwind CSS v4** + **shadcn/ui** (Radix) + `lucide-react` | Componentes acessíveis e customizáveis |
| Banco | **PostgreSQL** gerenciado (**Neon**, via integração Vercel) | Branch de banco separada para dev e produção |
| ORM | **Drizzle ORM** + `drizzle-kit` | Migrações versionadas no repositório |
| Autenticação | **Better Auth** | E-mail/senha, Google OAuth, plugin `twoFactor` (TOTP + códigos de backup) |
| E-mail | **Resend** + **React Email** | Verificação de e-mail, redefinição de senha, avisos de segurança |
| Validação | **Zod** (servidor e cliente) + **React Hook Form** | Mesmo schema nos dois lados |
| Gráficos | **Recharts** (via componentes de chart do shadcn/ui) | Carregados com `dynamic import` |
| PDF | **@react-pdf/renderer** (gerado no servidor, em Route Handler) | Gráficos do PDF desenhados com primitivas SVG do próprio react-pdf |
| Datas | **date-fns** + `date-fns-tz`, locale `ptBR` | Limites do mês calculados no fuso do usuário |
| Rate limiting | **Upstash Redis** + `@upstash/ratelimit` | Login, cadastro, reset de senha, 2FA, exportações |
| Tarefas agendadas | **Vercel Cron** | Recorrências, fechamento de faturas, alertas |
| PWA | **Serwist** | Use a integração compatível com Turbopack, se disponível; senão, build com webpack |
| Variáveis de ambiente | `@t3-oss/env-nextjs` + Zod | Build falha se faltar variável |
| Testes | **Vitest** + Testing Library (unit/integração) e **Playwright** (E2E) | |
| Qualidade | ESLint + Prettier (ou Biome), Husky + lint-staged | |
| CI | **GitHub Actions** | lint, typecheck, testes, build em cada PR |
| Observabilidade | Sentry (opcional, desativado se não houver DSN) | Sem dados financeiros nos logs |
| Gerenciador | **pnpm** | |

---

## 5. Modelo de dados

Use IDs não sequenciais (UUID v7 ou cuid2). Toda tabela de domínio tem `userId`, `createdAt` e `updatedAt`. Índices compostos começando por `userId` (ex.: `(userId, date)`, `(userId, categoryId)`).

**Regra de ouro do dinheiro:** valores monetários sempre em **centavos, como inteiro** (`bigint`). Nunca use `float`/`number` decimal para dinheiro. Formatação só na exibição, com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`. Crie um módulo `lib/money.ts` com funções puras e testadas (parse, format, soma, divisão em parcelas).

### Entidades

- **User / Session / Account (OAuth) / Verification / TwoFactor**: tabelas geradas pelo Better Auth.
- **UserPreferences**: `currency` (BRL), `locale` (pt-BR), `timezone`, `theme`, `onboardingCompletedAt`, `weekStartsOn`.
- **FinancialAccount** (contas): `name`, `type` (`checking` corrente, `savings` poupança, `cash` carteira/dinheiro, `investment` investimento, `other`), `initialBalanceCents`, `color`, `icon`, `includeInTotal` (bool), `archivedAt`.
- **CreditCard**: `name`, `limitCents`, `closingDay` (1–31), `dueDay` (1–31), `defaultPaymentAccountId`, `color`, `icon`, `archivedAt`.
- **CardInvoice** (fatura): `creditCardId`, `referenceMonth` (YYYY-MM), `closingDate`, `dueDate`, `status` (`open`, `closed`, `paid`), `paidAt`, `paymentTransactionId`. Única por `(creditCardId, referenceMonth)`.
- **Category**: `name`, `kind` (`expense` | `income`), `icon`, `color`, `parentId` (subcategoria, no máximo 1 nível), `budgetGroup` (`essentials` | `lifestyle` | `savings`, para a análise 50/30/20, apenas em despesas), `sortOrder`, `archivedAt`.
- **Transaction**: `type` (`expense` | `income` | `transfer`), `amountCents` (sempre positivo; o tipo define o sinal), `date` (tipo `date`, sem hora), `description`, `notes`, `categoryId` (obrigatório exceto em transferências), `accountId` **ou** `creditCardId` (exatamente um), `invoiceId` (quando cartão), `status` (`paid` | `pending`), `reportDate` (data usada nos relatórios; ver regras), `installmentGroupId`, `installmentNumber`, `installmentTotal`, `recurringRuleId`, `transferGroupId` (liga as duas pernas de uma transferência), `tags` (opcional, `text[]`).
- **RecurringRule**: modelo do lançamento (tipo, valor, descrição, categoria, conta/cartão), `frequency` (`weekly` | `monthly` | `yearly`), `interval`, `dayOfMonth`, `startDate`, `endDate` (opcional), `nextOccurrenceDate`, `autoMarkAsPaid` (bool), `active`.
- **Budget**: `categoryId`, `month` (YYYY-MM), `amountCents`. Única por `(userId, categoryId, month)`.
- **Goal**: `name`, `targetCents`, `targetDate` (opcional), `icon`, `color`, `linkedAccountId` (opcional), `status` (`active` | `achieved` | `archived`).
- **GoalContribution**: `goalId`, `amountCents` (positivo para depósito, negativo para retirada), `date`, `note`.
- **Notification**: `type`, `title`, `body`, `link`, `readAt`.
- **AuditLog**: `userId`, `event` (login, falha de login, 2FA ativado/desativado, troca de senha, exportação de dados, exclusão de conta), `ip`, `userAgent`, `createdAt`.

---

## 6. Regras de negócio

### 6.1 Isolamento entre usuários (crítico)
- Todo acesso a dados passa por uma camada `server/data/*` (ou repositórios) que **recebe o `userId` da sessão**, nunca do cliente.
- Toda Server Action e Route Handler: (1) valida sessão, (2) valida entrada com Zod, (3) verifica que os recursos referenciados (conta, categoria, cartão etc.) pertencem ao usuário.
- Testes de integração obrigatórios provando que o usuário A não consegue ler, editar ou excluir dados do usuário B em nenhuma entidade.

### 6.2 Saldos
- Saldo da conta = `initialBalance` + receitas pagas − despesas pagas ± transferências pagas.
- **Saldo previsto** do mês = saldo atual + lançamentos pendentes até o fim do mês (inclui faturas a vencer).
- Saldo total = soma das contas com `includeInTotal = true`.
- Transferências **não** contam como receita nem despesa em relatórios.

### 6.3 Cartões, faturas e parcelamento
- Compras no cartão não afetam o saldo de nenhuma conta até o pagamento da fatura.
- Fatura de uma compra: se a data da compra for **anterior** ao dia de fechamento do mês, ela entra na fatura que fecha nesse mês. Se for **no dia do fechamento ou depois**, entra na fatura seguinte. Trate meses com menos dias (fechamento dia 31 em fevereiro = último dia do mês).
- Parcelamento: compra de R$ 100,00 em 3x gera 3 transações (R$ 33,34 + R$ 33,33 + R$ 33,33). Os centavos restantes vão para a **primeira** parcela. Cada parcela cai em uma fatura consecutiva. Descrição exibida: "Geladeira (1/3)".
- Editar ou excluir uma compra parcelada pergunta: "só esta parcela", "esta e as próximas" ou "todas".
- **Limite disponível** = limite − soma das parcelas ainda não pagas (de todas as faturas abertas e futuras).
- Pagar fatura: cria uma transação de saída na conta escolhida (tipo `transfer` da conta para o cartão) e marca a fatura como `paid`. Permita pagamento parcial (o restante fica registrado como saldo devedor da fatura).
- **`reportDate`** (data usada nos relatórios): para contas, é igual a `date`. Para compras no cartão, é a **data de vencimento da fatura** da parcela. Assim o relatório mostra o gasto no mês em que ele de fato pesa no bolso. A lista de transações continua mostrando a data da compra.
- Fechamento de fatura: o cron diário muda o status de `open` para `closed` na data de fechamento.

### 6.4 Lançamentos recorrentes
- Um cron diário (`/api/cron/recurrences`, protegido por `CRON_SECRET`) gera as ocorrências cuja data chegou, como `pending` (ou `paid` se `autoMarkAsPaid`).
- **Idempotência obrigatória:** restrição única em `(recurringRuleId, date)`; rodar o cron duas vezes não pode duplicar lançamentos.
- O usuário vê as próximas ocorrências (próximos 30 dias) na tela "Recorrentes" e no dashboard ("Próximas contas").
- Editar uma recorrência pergunta: "só esta", "esta e as próximas" ou "todas as futuras".

### 6.5 Orçamentos
- Orçamento mensal por categoria de despesa (as subcategorias somam no orçamento da categoria-mãe).
- Ações rápidas: "Copiar orçamentos do mês anterior" e "Sugerir com base na média dos últimos 3 meses".
- Alertas (notificação in-app) ao atingir 80% e 100% do orçamento, um por limiar por mês. Verificados após cada mutação de transação.
- Exibir também quanto ainda pode gastar por dia até o fim do mês: (orçamento − gasto) ÷ dias restantes.

### 6.6 Metas
- Progresso = soma das contribuições ÷ valor-alvo.
- Se houver data-alvo: "Para chegar lá, guarde R$ X por mês" = restante ÷ meses restantes.
- Ao atingir 100%: status `achieved`, celebração visual discreta (confete curto, respeitando `prefers-reduced-motion`) e notificação.

### 6.7 Categorias
- No cadastro, criar automaticamente as categorias padrão abaixo (com ícone, cor e `budgetGroup`). O usuário pode renomear, mudar cor e ícone, criar novas, criar subcategorias, reordenar, arquivar e **mesclar** categorias.
- Excluir uma categoria com transações exige escolher para qual categoria movê-las.
- Ao digitar a descrição de uma transação, sugerir a categoria usada da última vez com descrição parecida (autocomplete das descrições anteriores do próprio usuário).

**Despesas (padrão):**
- Moradia (essentials): Aluguel/financiamento, Condomínio, Energia, Água, Internet e telefone, Manutenção
- Alimentação (essentials): Mercado, Restaurantes (lifestyle), Delivery (lifestyle), Padaria e lanches (lifestyle)
- Transporte (essentials): Combustível, Uber e táxi, Transporte público, Estacionamento e pedágio, Manutenção do veículo
- Saúde (essentials): Farmácia e remédios, Consultas e exames, Plano de saúde, Academia (lifestyle)
- Educação (essentials): Cursos, Material, Mensalidade
- Lazer (lifestyle): Viagens, Cinema e eventos, Hobbies
- Compras (lifestyle): Roupas, Eletrônicos, Casa e decoração
- Assinaturas e serviços (lifestyle): Streaming, Aplicativos, Outros serviços
- Cuidados pessoais (lifestyle)
- Pets (lifestyle)
- Impostos e taxas (essentials): Tarifas bancárias, Impostos, Juros e multas
- Presentes e doações (lifestyle)
- Investimentos e reserva (savings)
- Outros (lifestyle)

**Receitas (padrão):** Salário, Freelance/autônomo, Rendimentos, Reembolsos, Presentes recebidos, Outras receitas.

---

## 7. Telas e funcionalidades

### 7.1 Públicas
- **Landing page** simples e bonita: proposta de valor, 3–4 benefícios com ilustrações/ícones, screenshots/mockups do app, chamada para cadastro. Links para Termos de Uso e Política de Privacidade (LGPD).
- **Cadastro, login, "esqueci minha senha", verificação de e-mail, desafio 2FA.**

### 7.2 Onboarding (primeiro acesso, em passos, pode pular)
1. Boas-vindas e nome de exibição.
2. Criar a primeira conta (ex.: "Nubank", "Carteira") com saldo atual.
3. Cadastrar cartão de crédito (opcional).
4. Revisar categorias padrão (desmarcar as que não usa).
5. Renda mensal aproximada (opcional) e sugestão de orçamento inicial pela regra 50/30/20.
6. Instalar o app no celular (instruções PWA) e concluir.

### 7.3 Início (dashboard)
- Saudação ("Boa noite, Ana") e seletor de mês.
- Cards: **Saldo total**, **Receitas do mês**, **Despesas do mês**, **Resultado do mês** (com variação % vs mês anterior) e **Saldo previsto** no fim do mês.
- Gráfico de rosca: despesas por categoria (top 5 + "Outras"), clicável (leva às transações filtradas).
- Orçamentos: barras de progresso das categorias mais próximas do limite.
- Próximas contas: recorrências e faturas a vencer nos próximos 7–15 dias.
- Faturas abertas dos cartões, com limite disponível.
- Metas: progresso das 3 principais.
- Últimas 5 transações.
- 1–3 cards de **insight** (seção 8.3).

### 7.4 Transações
- Lista agrupada por dia, com total do dia, ícone e cor da categoria, conta/cartão, status (pago/pendente) e indicação de parcela/recorrência.
- Filtros: período, tipo, conta, cartão, categoria, status, faixa de valor, tags e busca por texto. Filtros refletidos na URL (compartilháveis e persistem ao recarregar).
- Totalizador do filtro (receitas, despesas, resultado).
- Formulário (drawer no mobile, modal no desktop): tipo (abas Despesa/Receita/Transferência), valor com máscara, descrição com autocomplete, categoria (seletor visual com ícones), data (atalhos "Hoje" e "Ontem"), conta ou cartão, parcelas (quando cartão), repetir (cria regra recorrente), pago/pendente, observações e tags.
- Ações em massa: recategorizar, marcar como pago, excluir.
- Paginação por cursor ou scroll infinito.

### 7.5 Contas e cartões
- Cards das contas com saldo atual e previsto; detalhe com extrato da conta.
- Cards dos cartões com fatura atual, data de fechamento e vencimento, limite usado/disponível (barra); detalhe com navegação entre faturas (anterior/atual/próximas), lista de compras da fatura e botão **Pagar fatura**.
- Transferência entre contas.
- Arquivar conta/cartão (mantém o histórico).

### 7.6 Categorias
Gerenciamento completo (6.7), com seletor de ícone e cor e prévia visual.

### 7.7 Orçamentos
Visão do mês: por categoria, orçado × gasto × restante, barra de progresso colorida (verde < 80%, âmbar 80–100%, vermelho > 100%), total geral e ações rápidas (copiar mês anterior, sugerir pela média).

### 7.8 Metas
Cards com ícone, progresso circular, valor guardado/alvo, data-alvo e valor mensal sugerido. Adicionar/retirar contribuição. Histórico.

### 7.9 Recorrentes
Lista de regras ativas com próxima data, valor e frequência; total mensal de gastos fixos; pausar, editar e encerrar.

### 7.10 Relatórios
Detalhado na seção 8.

### 7.11 Notificações
Sino no topo com contador; lista de alertas (orçamento, metas, faturas próximas do vencimento, recorrências pendentes).

### 7.12 Configurações
- **Perfil:** nome, e-mail, foto (opcional).
- **Preferências:** tema, fuso horário, primeiro dia da semana.
- **Segurança:** trocar senha, ativar/desativar 2FA (QR code + códigos de backup para baixar/imprimir), sessões ativas com dispositivo e local aproximado e opção de encerrar, histórico de eventos de segurança (AuditLog).
- **Dados (LGPD):** exportar todos os meus dados (JSON + CSV em ZIP) e excluir minha conta (confirmação digitando "EXCLUIR" + senha/2FA, apaga todos os dados).

---

## 8. Relatórios

### 8.1 Seletor de período
Mês (padrão), trimestre, ano ou intervalo personalizado. Comparação automática com o período anterior equivalente. Relatórios usam `reportDate` (6.3).

### 8.2 Conteúdo do relatório mensal
1. **Resumo:** receitas, despesas, resultado, **taxa de poupança** (resultado ÷ receitas), variação vs mês anterior e vs média dos últimos 3 meses.
2. **Despesas por categoria:** rosca + tabela (valor, % do total, variação vs mês anterior, mini-sparkline dos últimos 6 meses). Expandir para subcategorias.
3. **Evolução:** barras de receitas × despesas nos últimos 6 ou 12 meses, com linha do resultado.
4. **Ritmo de gastos:** gasto acumulado no mês × média dos meses anteriores no mesmo dia (mostra se você está gastando mais rápido que o normal).
5. **Calendário de gastos:** heatmap por dia; dia da semana com mais gastos.
6. **Maiores despesas:** top 10 transações do período.
7. **Orçamento × realizado** por categoria.
8. **Fixos × variáveis:** quanto vem de recorrências e quanto de gastos avulsos.
9. **Regra 50/30/20:** distribuição real entre essenciais, estilo de vida e poupança (via `budgetGroup`) comparada com a referência.
10. **Cartões:** total faturado por cartão e **parcelas já comprometidas nos próximos meses** (gráfico).
11. **Metas:** progresso no período.
12. **Receitas por fonte.**

### 8.3 Insights automáticos
Gere de 3 a 6 insights por período com **regras determinísticas** (sem IA), priorizados por relevância. Exemplos:
- "Seus gastos com Delivery foram 32% maiores que a média dos últimos 3 meses."
- "Assinaturas somam R$ 189,70 por mês, ou 4% da sua renda. Vale revisar se usa todas."
- "Reduzindo Restaurantes em 20%, você economizaria cerca de R$ 1.150 em um ano."
- "Parabéns! Você poupou 18% da sua renda este mês, acima dos 12% do mês passado."
- "Você já tem R$ 2.340 em parcelas comprometidas para o próximo mês."
- "Sexta-feira é o dia em que você mais gasta."

Cada insight tem tipo (positivo/atenção/dica), texto, valor e link para a visão filtrada. Implemente os insights como funções puras testadas, em `server/insights/`.

### 8.4 Exportação
- **PDF** (Route Handler, gerado no servidor): capa com logo e período, resumo, gráficos (rosca de categorias, barras de evolução, orçamento × realizado), tabela de categorias, maiores despesas, insights e rodapé com data de geração e paginação. Visual consistente com a identidade do app, legível impresso em preto e branco. Nome do arquivo: `meu-saldo-relatorio-2026-12.pdf`.
- **CSV** das transações do período (separador `;`, UTF-8 com BOM, valores no formato brasileiro, para abrir corretamente no Excel em português).
- Rate limit nas exportações. Gráficos e PDF carregados sob demanda (não entram no bundle inicial).

---

## 9. Segurança (checklist obrigatório)

- [ ] Better Auth com e-mail/senha (hash padrão seguro da biblioteca), **verificação de e-mail obrigatória** e Google OAuth.
- [ ] Política de senha: mínimo 8 caracteres, medidor de força no cadastro; se houver plugin/verificação de senhas vazadas disponível, ative.
- [ ] **2FA (TOTP)** com app autenticador + códigos de backup, opcional para o usuário. Atenção: no Better Auth o desafio 2FA protege o login por senha; o login via Google é protegido pela segurança da própria conta Google. Deixe isso claro na tela de segurança e documente a decisão. Se a versão instalada permitir exigir 2FA também após OAuth de forma suportada, me pergunte antes de implementar.
- [ ] Cookies de sessão `httpOnly`, `secure`, `SameSite=Lax`; expiração e renovação de sessão; encerrar outras sessões ao trocar a senha.
- [ ] Rate limiting (Upstash) em login, cadastro, reset de senha, verificação 2FA, envio de e-mail e exportações.
- [ ] Mensagens de erro de login genéricas (não revelar se o e-mail existe).
- [ ] Autorização em **toda** Server Action e Route Handler (6.1), com testes.
- [ ] Validação Zod de toda entrada no servidor; limites de tamanho (descrição, notas, quantidade de parcelas ≤ 48, valores ≤ limite razoável).
- [ ] Cabeçalhos de segurança: CSP (com nonce), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`.
- [ ] Proteção CSRF (padrão das Server Actions + verificação de origem no Better Auth).
- [ ] Rotas de cron protegidas por `CRON_SECRET`.
- [ ] Segredos apenas no servidor; `.env.example` documentado; nenhum segredo no repositório.
- [ ] AuditLog dos eventos de segurança e e-mail de aviso em: novo login em dispositivo desconhecido, 2FA desativado, senha alterada.
- [ ] Logs sem dados sensíveis (sem valores, descrições ou tokens).
- [ ] LGPD: Política de Privacidade, exportação e exclusão de dados (7.12).
- [ ] `pnpm audit` sem vulnerabilidades altas/críticas; Dependabot ou Renovate configurado.
- [ ] Revisão final de segurança na Fase 10 com relatório em `docs/SECURITY.md`.

---

## 10. Performance e qualidade

- Server Components por padrão; Client Components só onde há interatividade.
- Agregações (totais, por categoria, por mês) feitas em **SQL**, não em JavaScript sobre listas grandes.
- Streaming com `Suspense` e skeletons por seção do dashboard.
- Revalidação por tags após mutações (o dashboard reflete a nova transação imediatamente).
- `dynamic import` para Recharts, gerador de PDF e seletores pesados.
- Metas: Lighthouse ≥ 90 em Performance, Acessibilidade, Boas Práticas e SEO (landing) no mobile; LCP < 2,5s; nenhum erro no console.
- Seed de desenvolvimento: usuário demo (`demo@meusaldo.app`) com 12 meses de dados realistas (contas, 2 cartões, parcelamentos, recorrências, orçamentos, metas), para testar relatórios e gráficos.

### Testes obrigatórios
- **Unitários:** `money.ts` (parse, formatação, divisão em parcelas com centavos), cálculo de fatura (fechamento, meses curtos, virada de ano), geração de recorrências (idempotência, fim de mês), orçamentos, metas, insights.
- **Integração:** isolamento entre usuários em todas as entidades; Server Actions principais.
- **E2E (Playwright):** cadastro → onboarding → lançar despesa → ver no dashboard; compra parcelada no cartão → pagar fatura; criar orçamento → receber alerta; ativar 2FA → login com 2FA; exportar PDF.

---

## 11. Estrutura sugerida

```
src/
  app/
    (marketing)/          # landing, termos, privacidade
    (auth)/               # login, cadastro, reset, 2fa, verificação
    (app)/                # área logada: inicio, transacoes, contas, cartoes,
                          # categorias, orcamentos, metas, recorrentes,
                          # relatorios, notificacoes, configuracoes, onboarding
    api/
      auth/[...all]/      # Better Auth
      cron/               # recurrences, invoices, alerts
      reports/pdf/        # exportação PDF
      export/             # CSV e exportação LGPD
    manifest.ts
    sw.ts                 # service worker (Serwist)
  components/
    ui/                   # shadcn/ui
    charts/ forms/ layout/ shared/
  server/
    db/                   # schema Drizzle, client, migrations, seed
    data/                 # acesso a dados sempre escopado por userId
    actions/              # Server Actions
    services/             # regras de negócio (faturas, recorrências, orçamentos)
    insights/
    reports/
    auth/                 # config Better Auth
  lib/                    # money, dates, validators (zod), utils, env
  emails/                 # templates React Email
tests/ (unit, integration) e e2e/
```

Rotas da interface em português (`/inicio`, `/transacoes`, `/relatorios`...).

---

## 12. Plano de desenvolvimento por fases

Cada fase termina com: lint, typecheck, testes e build passando, commit, `PROGRESS.md` atualizado e resumo para mim.

### Fase 0: Fundação
**Objetivo:** projeto rodando com a base técnica e visual.
- Criar projeto Next.js 16 + TypeScript strict + pnpm; Tailwind v4; shadcn/ui; ESLint/Prettier; Husky.
- Validação de variáveis de ambiente; `.env.example` completo e comentado.
- Drizzle + Neon (conexão, primeira migração vazia, scripts `db:generate`, `db:migrate`, `db:seed`, `db:studio`).
- Design tokens da seção 3 (claro/escuro), fonte, `next-themes`, logo SVG e favicon.
- Layout base da área logada: sidebar (desktop), navegação inferior com botão "+" (mobile), topo com notificações e menu do usuário; páginas placeholder.
- Página `/design` (somente em dev) mostrando paleta, tipografia e componentes nos dois temas.
- Vitest e Playwright configurados com um teste de exemplo; GitHub Actions (lint, typecheck, test, build).
- `CLAUDE.md`, `PROGRESS.md`, `docs/PROMPT.md` e `README.md` (como rodar localmente).

**Aceite:** `pnpm dev` abre o layout bonito e responsivo, alternando o tema sem flash; CI verde.

### Fase 1: Autenticação e segurança base
- Better Auth: cadastro e login por e-mail/senha, verificação de e-mail (Resend + React Email), "esqueci minha senha", login com Google.
- 2FA TOTP com QR code, códigos de backup e tela de desafio.
- Middleware/proxy protegendo a área logada; redirecionamentos corretos.
- Rate limiting (Upstash) nas rotas de autenticação.
- Cabeçalhos de segurança e CSP.
- Configurações > Segurança: trocar senha, 2FA, sessões ativas, AuditLog.
- Telas de autenticação seguindo a identidade visual (layout dividido com ilustração no desktop).

**Aceite:** E2E de cadastro → verificação → login → ativar 2FA → logout → login com 2FA. Tentativas excessivas bloqueadas.

### Fase 2: Contas, categorias e onboarding
- Schema e migrações: UserPreferences, FinancialAccount, Category.
- Seed automático das categorias padrão no cadastro (6.7).
- CRUD de contas e categorias (subcategorias, ícone, cor, reordenar, arquivar, mesclar).
- Onboarding em passos (7.2), salvando o progresso.
- Camada de acesso a dados escopada por `userId` + testes de isolamento.

**Aceite:** novo usuário passa pelo onboarding e chega ao início com conta e categorias prontas; testes de isolamento verdes.

### Fase 3: Transações
- Schema Transaction; `lib/money.ts` completo e testado.
- Formulário rápido (despesa/receita/transferência) com máscara BRL, autocomplete de descrição e sugestão de categoria; atalho `N` e botão "+".
- Lista agrupada por dia, filtros na URL, busca, totalizador, ações em massa, paginação.
- Saldos das contas (atual e previsto) corretos.
- Excluir com "Desfazer".

**Aceite:** lançar uma despesa em ≤ 3 interações; saldos batem com cálculo manual em testes.

### Fase 4: Cartões, faturas e parcelamento
- Schema CreditCard e CardInvoice; serviço de cálculo de fatura (6.3) com testes de borda.
- Compra no cartão à vista e parcelada (centavos na 1ª parcela); edição/exclusão "só esta / esta e próximas / todas".
- Tela do cartão: navegação entre faturas, limite disponível, pagar fatura (total ou parcial).
- Cron de fechamento de faturas.

**Aceite:** compra de R$ 100 em 3x no dia do fechamento cai nas 3 faturas seguintes corretas; pagar a fatura reduz o saldo da conta escolhida.

### Fase 5: Recorrências
- Schema RecurringRule; criar recorrência a partir do formulário de transação ("Repetir").
- Cron diário idempotente (`CRON_SECRET`), configurado em `vercel.json`.
- Tela "Recorrentes", próximas ocorrências e edição "só esta / próximas / todas".

**Aceite:** rodar o cron duas vezes não duplica nada; aluguel mensal no dia 31 funciona em fevereiro.

### Fase 6: Orçamentos, metas e notificações
- Orçamentos mensais por categoria, copiar mês anterior, sugerir pela média, "pode gastar R$ X/dia".
- Metas com contribuições, valor mensal sugerido e celebração ao concluir.
- Sistema de notificações in-app (sino) com alertas de 80%/100% do orçamento, faturas a vencer e metas atingidas.

**Aceite:** ultrapassar 80% de um orçamento gera exatamente uma notificação naquele mês.

### Fase 7: Dashboard e relatórios
- Dashboard completo (7.3) com streaming e skeletons.
- Página de relatórios (8.1–8.3) com todos os gráficos, comparativos e insights.
- Agregações em SQL; consultas indexadas e testadas.
- Seed do usuário demo com 12 meses de dados.

**Aceite:** relatórios corretos com o usuário demo (verificados por testes); gráficos bonitos e legíveis nos dois temas e no mobile.

### Fase 8: Exportações
- PDF do relatório (8.4) gerado no servidor, fiel à identidade visual.
- CSV de transações no padrão brasileiro.
- Exportação LGPD (ZIP com JSON + CSV) e exclusão de conta.

**Aceite:** o PDF abre corretamente, fica bonito na tela e legível impresso; o CSV abre corretamente no Excel em português.

### Fase 9: PWA, polimento e acessibilidade
- PWA com Serwist: manifest, ícones, splash, cache de assets, página offline amigável, prompt de instalação (incluindo instruções para iPhone/Safari).
- Revisão de UX em todas as telas: estados vazios, loading, erros, microinterações, textos.
- Auditoria de acessibilidade (axe + navegação por teclado + leitor de tela básico) e correções.
- Lighthouse ≥ 90; otimizações de bundle.
- Landing page, Termos de Uso e Política de Privacidade.

**Aceite:** app instalável no Android e iOS; Lighthouse e axe sem problemas graves.

### Fase 10: Hardening, testes finais e deploy
- Revisão completa do checklist de segurança (seção 9) com relatório em `docs/SECURITY.md`.
- Cobertura de testes das regras de negócio ≥ 80%; E2E de todos os fluxos principais.
- Deploy na Vercel: integração com Neon, variáveis de ambiente, crons, domínio, Google OAuth em produção, Resend com domínio verificado, Upstash.
- `docs/DEPLOY.md` com o passo a passo, escrito para alguém não especialista.
- `README.md` final.

**Aceite:** aplicação em produção funcionando ponta a ponta, CI verde, documentação completa.

---

## 13. O que eu (dono do projeto) vou precisar providenciar

Liste no `README.md` e me avise na fase em que cada item for necessário:
- Conta na **Vercel** e repositório no **GitHub**.
- Banco **Neon** (pode ser criado pela integração da Vercel).
- Credenciais **Google OAuth** (Google Cloud Console), com instruções passo a passo.
- Conta **Resend** (API key; domínio verificado para produção).
- Banco **Upstash Redis** (pode ser criado pela integração da Vercel).
- `BETTER_AUTH_SECRET` e `CRON_SECRET` (gere e me diga como).

---

## 14. Fora do escopo da versão 1

Não implemente agora, mas mantenha a arquitetura preparada para:
- importação de extratos (OFX/CSV) e Open Finance;
- múltiplas moedas;
- contas compartilhadas (casal/família);
- insights com IA;
- app nativo.

---

## 15. Definição de pronto (vale para toda entrega)

- Funciona no Chrome, Safari, Firefox e Edge atuais, no desktop e no celular (largura mínima de 360px).
- Temas claro e escuro revisados.
- Sem erros de TypeScript, lint ou console.
- Entradas validadas no servidor e autorização verificada.
- Testes relevantes escritos e passando.
- Textos em português claro e amigável.
- `PROGRESS.md` atualizado.
