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
| `pnpm test:integration`     | Testes com banco de verdade (autenticação, isolamento). Precisa do `docker compose up -d` (Postgres na porta 5433)                    |
| `pnpm test:e2e`             | Ponta a ponta (Playwright). Rode `pnpm build` antes, com o `docker compose up -d`; na 1ª vez, `pnpm exec playwright install chromium` |
| `pnpm db:generate`          | Gera uma migração a partir do schema                                                                                                  |
| `pnpm db:migrate`           | Aplica as migrações no banco                                                                                                          |
| `pnpm db:seed`              | Popula o banco com dados de exemplo                                                                                                   |
| `pnpm db:studio`            | Abre o Drizzle Studio para ver os dados                                                                                               |

## O que o dono do projeto precisa providenciar

Cada item será pedido na fase em que for necessário.

| Item                         | Quando         | Como                                                                                                                            |
| ---------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Repositório no **GitHub**    | Agora          | Crie um repositório privado e envie o código (`git remote add origin ...` e `git push -u origin main`).                         |
| Banco **Neon**               | Agora (Fase 0) | Crie em [neon.tech](https://neon.tech) ou pela integração da Vercel. Use uma branch para desenvolvimento e outra para produção. |
| `BETTER_AUTH_SECRET`         | Fase 1         | Gere com `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.                                      |
| Conta **Resend** (API key)   | Fase 1         | [resend.com](https://resend.com). Em produção, verifique um domínio.                                                            |
| Credenciais **Google OAuth** | Fase 1         | Veja "Login com o Google" abaixo.                                                                                               |
| Banco **Upstash Redis**      | Fase 1         | [upstash.com](https://upstash.com) ou integração da Vercel.                                                                     |
| `CRON_SECRET`                | Fase 4         | Mesmo comando do `BETTER_AUTH_SECRET`.                                                                                          |
| Conta na **Vercel**          | Fase 10        | [vercel.com](https://vercel.com), conectada ao GitHub.                                                                          |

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
- Limite de tentativas por IP em login, cadastro, recuperação de senha e 2FA.
- Lista de aparelhos conectados (com opção de encerrar) e histórico de segurança em **Configurações > Segurança**; aviso por e-mail em acesso de aparelho novo, troca de senha e desativação do 2FA.
- Cabeçalhos de segurança e Content Security Policy com nonce em todas as páginas.
