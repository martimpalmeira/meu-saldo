# Meu Saldo

Gestão financeira pessoal, simples e em português: registre gastos em segundos, planeje o mês com orçamentos, controle cartões e parcelas e alcance suas metas. Roda no navegador e pode ser instalado no celular (PWA).

> Projeto em desenvolvimento por fases. Veja o andamento em [`PROGRESS.md`](PROGRESS.md) e a especificação em [`docs/PROMPT.md`](docs/PROMPT.md).

## Tecnologias

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · Drizzle ORM · PostgreSQL (Neon) · Better Auth · Vitest · Playwright · pnpm.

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

Abra `.env.local` e preencha pelo menos a `DATABASE_URL`:

- **Neon:** no painel do projeto, clique em _Connect_, escolha uma branch de desenvolvimento, marque _Connection pooling_ e copie a URL.
- **Docker:** rode `docker compose up -d` e use `postgres://meusaldo:meusaldo@localhost:5432/meusaldo`.

As demais variáveis são explicadas no próprio arquivo e passam a ser necessárias nas próximas fases.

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

| Comando                     | O que faz                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                  | Inicia em modo de desenvolvimento                                                                                         |
| `pnpm build` e `pnpm start` | Gera e roda a versão de produção                                                                                          |
| `pnpm lint`                 | Verifica o código (ESLint)                                                                                                |
| `pnpm format`               | Formata o código (Prettier)                                                                                               |
| `pnpm typecheck`            | Verifica os tipos (TypeScript)                                                                                            |
| `pnpm test`                 | Testes unitários e de componentes (Vitest)                                                                                |
| `pnpm test:e2e`             | Testes de ponta a ponta (Playwright). Rode `pnpm build` antes e, na primeira vez, `pnpm exec playwright install chromium` |
| `pnpm db:generate`          | Gera uma migração a partir do schema                                                                                      |
| `pnpm db:migrate`           | Aplica as migrações no banco                                                                                              |
| `pnpm db:seed`              | Popula o banco com dados de exemplo                                                                                       |
| `pnpm db:studio`            | Abre o Drizzle Studio para ver os dados                                                                                   |

## O que o dono do projeto precisa providenciar

Cada item será pedido na fase em que for necessário.

| Item                         | Quando         | Como                                                                                                                            |
| ---------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Repositório no **GitHub**    | Agora          | Crie um repositório privado e envie o código (`git remote add origin ...` e `git push -u origin main`).                         |
| Banco **Neon**               | Agora (Fase 0) | Crie em [neon.tech](https://neon.tech) ou pela integração da Vercel. Use uma branch para desenvolvimento e outra para produção. |
| `BETTER_AUTH_SECRET`         | Fase 1         | Gere com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.                                      |
| Conta **Resend** (API key)   | Fase 1         | [resend.com](https://resend.com). Em produção, verifique um domínio.                                                            |
| Credenciais **Google OAuth** | Fase 1         | Passo a passo será fornecido na Fase 1 (Google Cloud Console).                                                                  |
| Banco **Upstash Redis**      | Fase 1         | [upstash.com](https://upstash.com) ou integração da Vercel.                                                                     |
| `CRON_SECRET`                | Fase 4         | Mesmo comando do `BETTER_AUTH_SECRET`.                                                                                          |
| Conta na **Vercel**          | Fase 10        | [vercel.com](https://vercel.com), conectada ao GitHub.                                                                          |
