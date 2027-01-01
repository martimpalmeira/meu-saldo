# Meu Saldo

Gestão financeira pessoal, simples e em português: registre gastos em segundos, planeje o mês com orçamentos, controle cartões e parcelas e alcance suas metas. Roda no navegador e pode ser instalado no celular (PWA).

| Documento                              | Para quê                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------- |
| [`docs/DEPLOY.md`](docs/DEPLOY.md)     | Colocar o app no ar (Vercel, Neon, Upstash, Resend, Google), passo a passo      |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Relatório de segurança: cada item do checklist, onde está e qual teste comprova |
| [`PROGRESS.md`](PROGRESS.md)           | O que foi entregue em cada fase, decisões e pendências                          |
| [`docs/PROMPT.md`](docs/PROMPT.md)     | Especificação completa (fonte de verdade)                                       |
| [`CLAUDE.md`](CLAUDE.md)               | Convenções do código, para quem for mexer no projeto                            |

## O que o app faz

- **Lançamentos em segundos:** despesa, receita e transferência com 3 toques (atalho `N` no computador), categorias e subcategorias, etiquetas, busca e filtros.
- **Contas e cartões:** saldos por conta, faturas calculadas pelo dia de fechamento, compras parceladas e pagamento de fatura.
- **Recorrências:** salário, aluguel e assinaturas lançados sozinhos todo mês.
- **Orçamentos e metas:** quanto ainda dá para gastar por dia, alertas em 80% e 100%, regra 50/30/20 e metas com plano mensal.
- **Início e relatórios:** resumo do mês, próximas contas, gráficos, gastos por conta e cartão, comparação com períodos anteriores e dicas automáticas. Download em PDF e CSV (Excel em português).
- **Segurança e privacidade:** confirmação de e-mail, login com Google, verificação em duas etapas, histórico de acessos, exportação de todos os dados e exclusão da conta (LGPD).
- **App no celular:** instalável (PWA), com tema claro e escuro, acessível (WCAG 2.2 AA) e com página própria para quando falta internet.

## Tecnologias

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · Drizzle ORM · PostgreSQL (Neon) · Better Auth · Upstash Redis · Resend · Recharts · react-pdf · Serwist (PWA) · Vitest · Playwright · pnpm. Hospedagem na Vercel.

## Como rodar localmente

### 1. Pré-requisitos

- [Node.js](https://nodejs.org) 22 ou mais novo (recomendado: 24).
- pnpm: `corepack enable` (já vem com o Node) ou `npm i -g pnpm`.
- Um banco PostgreSQL: [Neon](https://neon.tech) (recomendado) **ou** Docker Desktop para rodar um Postgres local.

### 2. Instalar as dependências

```bash
pnpm install
```

### 3. Configurar as variáveis de ambiente

```bash
cp .env.example .env.local
```

Abra `.env.local` e preencha pelo menos a `DATABASE_URL` e o `BETTER_AUTH_SECRET`:

- **Neon:** no painel do projeto, clique em _Connect_, escolha uma branch de desenvolvimento, marque _Connection pooling_ e copie a URL.
- **Docker:** rode `docker compose up -d` e use `postgres://meusaldo:meusaldo@localhost:5433/meusaldo`.

- **`BETTER_AUTH_SECRET`:** gere com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.

Em desenvolvimento, sem `RESEND_API_KEY`, os e-mails (confirmação de cadastro, troca de senha) **não são enviados**: o link aparece no terminal do `pnpm dev`. Sem Upstash, o limite de tentativas fica em memória. Sem as credenciais do Google, o botão "Continuar com o Google" não aparece. Em produção os três são obrigatórios (o app se recusa a funcionar sem Resend e Upstash).

### 4. Preparar o banco

```bash
pnpm db:migrate
pnpm db:seed
```

### 5. Iniciar

```bash
pnpm dev
```

Acesse http://localhost:3000. O guia visual (cores, tipografia e componentes) fica em http://localhost:3000/design (só em desenvolvimento).

## Comandos úteis

| Comando                     | O que faz                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                  | Inicia em modo de desenvolvimento                                                                                                     |
| `pnpm build` e `pnpm start` | Gera e roda a versão de produção                                                                                                      |
| `pnpm lint`                 | Verifica o código (ESLint)                                                                                                            |
| `pnpm format`               | Formata o código (Prettier)                                                                                                           |
| `pnpm typecheck`            | Verifica os tipos (TypeScript)                                                                                                        |
| `pnpm test`                 | Testes unitários e de componentes (Vitest)                                                                                            |
| `pnpm test:coverage`        | Todos os testes do Vitest com cobertura (mínimo de 80% nas regras de negócio). Precisa do Postgres do Docker                          |
| `pnpm test:integration`     | Testes com banco de verdade (autenticação, isolamento). Precisa do `docker compose up -d` (Postgres na porta 5433)                    |
| `pnpm test:e2e`             | Ponta a ponta (Playwright). Rode `pnpm build` antes, com o `docker compose up -d`; na 1ª vez, `pnpm exec playwright install chromium` |
| `pnpm db:generate`          | Gera uma migração a partir do schema                                                                                                  |
| `pnpm db:migrate`           | Aplica as migrações no banco                                                                                                          |
| `pnpm db:seed`              | Popula o banco com dados de exemplo                                                                                                   |
| `pnpm db:studio`            | Abre o Drizzle Studio para ver os dados                                                                                               |

## O que o dono do projeto precisa providenciar

Para desenvolver, os itens já estão prontos. Para publicar, siga o [`docs/DEPLOY.md`](docs/DEPLOY.md), que usa versões **de produção** separadas de cada item.

| Item                                   | Situação (13/12/2026)            | Como                                                                                                                               |
| -------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Repositório no **GitHub**              | ✅ Criado                        | Envie as novidades com `git push origin main`.                                                                                     |
| Banco **Neon**                         | ✅ Desenvolvimento · ⏳ produção | Uma branch `production` separada (DEPLOY, passo 2).                                                                                |
| **Upstash Redis**                      | ✅ Desenvolvimento · ⏳ produção | Um banco separado para produção (DEPLOY, passo 3).                                                                                 |
| **Google OAuth**                       | ✅ Desenvolvimento · ⏳ produção | Endereços de produção e publicação da tela de consentimento (DEPLOY, passo 8).                                                     |
| `BETTER_AUTH_SECRET` e `CRON_SECRET`   | ⏳ Gerar para produção           | Comando no DEPLOY, passo 4. Nunca reuse os de desenvolvimento.                                                                     |
| Conta **Vercel**                       | ⏳                               | [vercel.com](https://vercel.com), entrando com o GitHub (DEPLOY, passo 5).                                                         |
| Conta **Resend**                       | ⏳                               | [resend.com](https://resend.com): a chave basta para testar sozinho; para enviar a todos, verifique um domínio (DEPLOY, passo 12). |
| **Domínio**                            | ⏳                               | Ex.: `.com.br` no [Registro.br](https://registro.br) (DEPLOY, passo 11).                                                           |
| Responsável e e-mail de contato (LGPD) | ⏳                               | `NEXT_PUBLIC_LEGAL_NAME` e `NEXT_PUBLIC_CONTACT_EMAIL`, que aparecem nos Termos e na Política de Privacidade.                      |

## Login com o Google

1. Acesse o [Google Cloud Console](https://console.cloud.google.com) e crie (ou escolha) um projeto.
2. Em **APIs e serviços > Tela de consentimento OAuth**: tipo **Externo**, nome "Meu Saldo", e-mail de suporte e logo. Escopos: `openid`, `email` e `profile` (os padrões). Enquanto o app estiver em "Teste", só os e-mails cadastrados em "Usuários de teste" conseguem entrar; para liberar para todos, clique em **Publicar aplicativo**.
3. Em **APIs e serviços > Credenciais > Criar credenciais > ID do cliente OAuth**: tipo **Aplicativo da Web**.
   - **Origens JavaScript autorizadas:** `http://localhost:3000` e, em produção, `https://seu-dominio.com.br`.
   - **URIs de redirecionamento autorizados:** `http://localhost:3000/api/auth/callback/google` e `https://seu-dominio.com.br/api/auth/callback/google`.
4. Copie o **ID do cliente** e a **Chave secreta** para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` (no `.env.local` e, em produção, nas variáveis da Vercel).

Se alguém já tiver criado conta com o mesmo e-mail usando senha, o Google é vinculado à conta existente. Se esse cadastro com senha nunca foi confirmado, a senha é descartada por segurança (evita que um estranho "reserve" o seu e-mail).

## Segurança

- Senhas com pelo menos 8 caracteres, checadas contra vazamentos conhecidos (Have I Been Pwned, sem enviar a senha), guardadas com scrypt.
- Confirmação de e-mail obrigatória; links de confirmação e de nova senha valem 1 hora.
- Verificação em duas etapas (app autenticador) com 10 códigos de backup. Ela protege a entrada com **e-mail e senha**; quem entra com o Google é protegido pela verificação da própria conta Google.
- Limite de tentativas em login, cadastro, recuperação de senha, 2FA, e-mails e exportações.
- Cada pessoa só enxerga os próprios dados: o servidor sempre usa o usuário da sessão, e o banco recusa vínculos entre contas de pessoas diferentes. Testes automáticos conferem isso em todas as ações.
- Lista de aparelhos conectados (com opção de encerrar) e histórico de segurança em **Configurações > Segurança**; aviso por e-mail em acesso de aparelho novo, troca de senha e desativação do 2FA.
- Cabeçalhos de segurança e Content Security Policy com nonce em todas as páginas; saldos e histórico nunca ficam guardados no aparelho.
- **Funciona sem internet para lançar:** o lançamento fica no aparelho como "aguardando internet" e é enviado sozinho quando a conexão volta, sem duplicar.

Relatório completo: [`docs/SECURITY.md`](docs/SECURITY.md).

## Qualidade

- **Testes:** unitários e de componentes (Vitest), integração com Postgres de verdade (autorização, isolamento entre usuários, relatórios, exportações) e ponta a ponta no Chrome do computador e do celular (Playwright): cadastro → onboarding → primeira despesa; cartão parcelado → pagar fatura; orçamento → alerta; 2FA; PDF; acessibilidade (axe) e PWA.
- **Cobertura:** mínimo de 80% nas regras de negócio, conferido no CI.
- **CI:** cada push roda lint, formatação, tipos, todos os testes com cobertura, build e E2E (`.github/workflows/ci.yml`). O Dependabot propõe atualizações toda semana.
