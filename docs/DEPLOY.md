# Como colocar o Meu Saldo no ar

Passo a passo para publicar o app na **Vercel**, com banco no **Neon**, limite de tentativas no **Upstash**, e-mails pelo **Resend** e login com o **Google**. Não precisa ser especialista: siga na ordem, e cada passo diz onde clicar e o que copiar.

> **Tempo estimado:** 1 hora na primeira vez, sem contar a espera do domínio (alguns minutos a 1 dia).
>
> **Custo:** tudo cabe nos planos gratuitos para começar. O único gasto obrigatório é o **domínio** (um `.com.br` custa cerca de R$ 40 por ano no [Registro.br](https://registro.br)).

## Visão geral

```
Navegador ──► Vercel (o app, região São Paulo)
                 ├──► Neon (banco de dados, São Paulo)
                 ├──► Upstash (limite de tentativas)
                 ├──► Resend (e-mails)
                 └──► Google (login com Google)
Vercel Cron ──► /api/cron/daily, todo dia às 6h (horário de Brasília)
```

Você pode publicar em duas etapas:

1. **Etapa 1, sem domínio:** o app fica em `https://meu-saldo-xxxx.vercel.app`. Os e-mails só chegam para o **seu** endereço (limite do Resend sem domínio). Serve para testar tudo sozinho.
2. **Etapa 2, com domínio:** o app vai para `https://seudominio.com.br` e os e-mails passam a chegar para qualquer pessoa. Só então convide outras pessoas.

---

## Etapa 1: o app no ar (sem domínio)

### 1. Envie o código para o GitHub

No terminal, na pasta do projeto:

```powershell
git push origin main
```

Abra o repositório no GitHub e confira em **Actions** se o CI ficou verde (leva uns 10 minutos).

### 2. Crie o banco de produção no Neon

Use um banco **separado** do de desenvolvimento.

1. Entre em [console.neon.tech](https://console.neon.tech) e abra o projeto do Meu Saldo.
2. Em **Branches**, clique em **Create branch**, dê o nome `production` e crie a partir de uma branch **vazia** (opção _Schema only_ ou um projeto novo). Não copie os dados de desenvolvimento.
3. Clique em **Connect**, escolha a branch `production` e copie **duas** URLs:
   - com **Connection pooling ligado** → será a `DATABASE_URL`;
   - com **Connection pooling desligado** → será a `DATABASE_URL_UNPOOLED` (usada só para aplicar as migrações).
4. Confira se a região é **AWS São Paulo (sa-east-1)**. O app vai rodar em São Paulo, perto do banco.

> **Alternativa:** na Vercel, em **Storage › Neon**, a integração cria o banco e preenche as duas variáveis sozinha.

### 3. Crie o Redis de produção no Upstash

1. Entre em [console.upstash.com](https://console.upstash.com) e clique em **Create Database** (tipo Redis), com o nome `meu-saldo-producao` e a região **São Paulo** (ou a mais próxima disponível).
2. Na página do banco, em **REST API**, copie:
   - `UPSTASH_REDIS_REST_URL`;
   - `UPSTASH_REDIS_REST_TOKEN`.

> Se criar pelo painel da Vercel (**Storage › Upstash**), os nomes podem vir como `KV_REST_API_URL` e `KV_REST_API_TOKEN`. Nesse caso, crie também `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN` com os mesmos valores.

### 4. Gere os dois segredos

Rode duas vezes (uma para cada segredo) e guarde os resultados num gerenciador de senhas:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

- O primeiro será o `BETTER_AUTH_SECRET` (assina as sessões).
- O segundo será o `CRON_SECRET` (protege a tarefa diária).

**Não reuse os de desenvolvimento.** Se um segredo vazar, troque-o na Vercel e faça um novo deploy. Trocar o `BETTER_AUTH_SECRET` desconecta todo mundo, e isso é esperado.

### 5. Crie o projeto na Vercel

1. Entre em [vercel.com](https://vercel.com) com a conta do GitHub e clique em **Add New › Project**.
2. Escolha o repositório do Meu Saldo e clique em **Import**. A Vercel reconhece o Next.js sozinha. Não mude os comandos: eles vêm do `vercel.json`.
3. Abra **Environment Variables** e cadastre as variáveis abaixo, marcando só **Production**:

| Variável                       | Valor                                                                    |
| ------------------------------ | ------------------------------------------------------------------------ |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` (faz a Vercel usar o pnpm do projeto)                                |
| `NEXT_PUBLIC_APP_URL`          | `https://NOME-DO-PROJETO.vercel.app` (ajuste no passo 7)                 |
| `BETTER_AUTH_URL`              | o mesmo valor acima                                                      |
| `BETTER_AUTH_SECRET`           | o 1º segredo do passo 4                                                  |
| `CRON_SECRET`                  | o 2º segredo do passo 4                                                  |
| `DATABASE_URL`                 | URL do Neon **com** pooling (passo 2)                                    |
| `DATABASE_URL_UNPOOLED`        | URL do Neon **sem** pooling (passo 2)                                    |
| `UPSTASH_REDIS_REST_URL`       | do passo 3                                                               |
| `UPSTASH_REDIS_REST_TOKEN`     | do passo 3                                                               |
| `RESEND_API_KEY`               | sua chave do Resend ([resend.com/api-keys](https://resend.com/api-keys)) |
| `EMAIL_FROM`                   | `Meu Saldo <onboarding@resend.dev>` (muda na Etapa 2)                    |
| `GOOGLE_CLIENT_ID`             | do Google Cloud (passo 8)                                                |
| `GOOGLE_CLIENT_SECRET`         | do Google Cloud (passo 8)                                                |
| `NEXT_PUBLIC_LEGAL_NAME`       | quem responde pelo app (seu nome ou o da empresa)                        |
| `NEXT_PUBLIC_CONTACT_EMAIL`    | e-mail para pedidos sobre dados pessoais (LGPD)                          |

**Não cadastre** `MAIL_TRANSPORT`, `AUTH_DISABLE_HIBP`, `DEMO_PASSWORD` nem `SENTRY_DSN`: são só de desenvolvimento e testes.

4. Clique em **Deploy**.

### 6. Acompanhe o primeiro deploy

No log do build, procure a linha `[vercel-build] production: aplicando migrações do banco...`. Ela confirma que as tabelas foram criadas no Neon. Se o build falhar, veja "Problemas comuns" no fim deste guia.

### 7. Ajuste o endereço

1. Quando o deploy terminar, copie o endereço que a Vercel mostrar (ex.: `https://meu-saldo-abc.vercel.app`).
2. Se for diferente do que você cadastrou, corrija `NEXT_PUBLIC_APP_URL` e `BETTER_AUTH_URL` em **Settings › Environment Variables**.
3. Em **Deployments**, clique nos três pontos do último deploy e escolha **Redeploy**. Variáveis `NEXT_PUBLIC_*` entram no build, por isso o redeploy é necessário.

### 8. Libere o login com o Google em produção

1. No [Google Cloud Console](https://console.cloud.google.com), abra **APIs e serviços › Credenciais** e edite o cliente OAuth do Meu Saldo.
2. Em **Origens JavaScript autorizadas**, adicione o endereço do app (ex.: `https://meu-saldo-abc.vercel.app`).
3. Em **URIs de redirecionamento autorizados**, adicione o endereço + `/api/auth/callback/google`.
4. Em **Tela de consentimento OAuth**, clique em **Publicar aplicativo**. Sem isso, só os "usuários de teste" conseguem entrar com o Google.

> Dica: crie um cliente OAuth separado para produção, assim o de desenvolvimento pode continuar aceitando `localhost`.

### 9. Confira a tarefa diária

Em **Settings › Cron Jobs**, deve aparecer `/api/cron/daily` às `0 9 * * *` (9h UTC = 6h em Brasília). Clique em **Run** para testar: a resposta tem que ser `200`. Se vier `401`, o `CRON_SECRET` não está cadastrado.

### 10. Teste de ponta a ponta

No celular e no computador:

- [ ] Criar conta com o seu e-mail, receber o e-mail de confirmação e entrar.
- [ ] Passar pelo onboarding, lançar uma despesa e vê-la no Início.
- [ ] Entrar com o Google.
- [ ] Ativar a verificação em duas etapas, sair e entrar de novo com o código.
- [ ] Baixar o PDF de um relatório.
- [ ] Instalar o app no celular (Android: menu › Instalar app; iPhone: Safari › Compartilhar › Adicionar à Tela de Início).

---

## Etapa 2: domínio próprio e e-mails para todos

### 11. Compre e conecte o domínio

1. Compre o domínio (ex.: `meusaldo.com.br` no [Registro.br](https://registro.br)).
2. Na Vercel, em **Settings › Domains**, adicione o domínio. A Vercel mostra os registros DNS para criar.
3. No Registro.br, em **DNS › Editar zona**, crie esses registros. Leva de minutos a algumas horas para valer, e o HTTPS é ativado sozinho.

### 12. Verifique o domínio no Resend

1. Em [resend.com/domains](https://resend.com/domains), clique em **Add Domain** e digite o domínio. Prefira um subdomínio só para e-mails, como `mail.meusaldo.com.br`.
2. Crie no Registro.br os registros que o Resend mostrar (SPF, DKIM e, se pedir, MX) e espere o status ficar **Verified**.
3. Na Vercel, mude `EMAIL_FROM` para `Meu Saldo <nao-responda@mail.meusaldo.com.br>`.

### 13. Troque o endereço do app para o domínio

1. Na Vercel, mude `NEXT_PUBLIC_APP_URL` e `BETTER_AUTH_URL` para `https://meusaldo.com.br` (sem barra no final).
2. No Google Cloud, adicione o novo endereço nas origens e o novo `/api/auth/callback/google` nos redirecionamentos.
3. Faça um **Redeploy** e repita o teste do passo 10.
4. Depois de algumas semanas no ar e tudo estável, cadastre o domínio em [hstspreload.org](https://hstspreload.org). Os navegadores passam a só abrir o site por HTTPS.

---

## Dia a dia

- **Atualizar o app:** todo `git push` na `main` publica sozinho. As migrações novas são aplicadas no build de produção.
- **Voltar uma versão:** em **Deployments**, escolha um deploy anterior e clique em **Instant Rollback**. Atenção: isso **não** desfaz migrações do banco. Se uma versão nova mudou tabelas, prefira corrigir com um novo deploy.
- **Backups:** o Neon guarda o histórico do banco e permite restaurar para um momento anterior (**Branches › Restore**). Veja quantos dias o seu plano guarda.
- **Previews (pull requests):** a Vercel monta um preview para cada PR, inclusive os do Dependabot. Para o build do preview passar, cadastre as variáveis também em **Preview**, usando o banco e o Redis de **desenvolvimento**, nunca os de produção. Nos previews, as migrações só rodam se você criar `MIGRATE_ON_PREVIEW=1`. Faça isso só se cada preview tiver o próprio banco (integração Neon com "branch por preview").
- **Dependências:** o Dependabot abre PRs semanais. Se o CI ficar verde, pode aceitar as atualizações pequenas.

## Para o app ficar o mais rápido possível

O código já está otimizado; estes três pontos dependem das suas contas:

1. **Upstash em São Paulo.** Toda ação (salvar, editar, excluir) consulta o Upstash antes. Confira a região no painel: se não for `sa-east-1`, crie outro banco em São Paulo e troque as duas variáveis na Vercel. Não há dados para copiar (são só contadores de tentativas).
2. **Neon em São Paulo** (`sa-east-1`), a mesma região das funções da Vercel.
3. **Primeiro acesso depois de um tempo parado.** No plano gratuito, o Neon desliga o banco após 5 minutos sem uso, e o primeiro acesso seguinte espera algumas centenas de milissegundos. Só um plano pago permite desligar isso (**Scale to zero**). Só vale a pena quando houver usuários de verdade.

## Problemas comuns

| O que aparece                                         | O que fazer                                                                                                                                                                               |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build falha com `Configuração de produção incompleta` | Siga a lista da mensagem: o endereço precisa começar com `https://` e o `CRON_SECRET` precisa existir.                                                                                    |
| Build falha com `Invalid environment variables`       | Falta uma variável obrigatória ou ela está num formato inválido (ex.: URL sem `https://`). O nome aparece na mensagem.                                                                    |
| Build falha em `drizzle-kit migrate`                  | Confira `DATABASE_URL_UNPOOLED` (URL **sem** pooling) e se a branch do Neon está ativa.                                                                                                   |
| Build falha ao instalar pacotes (`pnpm`)              | Confira se `ENABLE_EXPERIMENTAL_COREPACK=1` está cadastrada.                                                                                                                              |
| Site abre, mas dá erro ao entrar ou cadastrar         | Veja os logs em **Logs**. `Rate limiting requires Upstash Redis` significa que faltam as variáveis do Upstash. `E-mail delivery requires RESEND_API_KEY` significa que falta a do Resend. |
| E-mail de confirmação não chega                       | Na Etapa 1, o Resend só entrega para o e-mail da sua conta Resend (faça a Etapa 2). Olhe também o spam e o painel **Emails** do Resend.                                                   |
| Google mostra `redirect_uri_mismatch`                 | O endereço em **URIs de redirecionamento** precisa ser exatamente `https://SEU-ENDERECO/api/auth/callback/google`.                                                                        |
| Google diz que o app não foi verificado               | Normal enquanto a tela de consentimento estiver em teste. Publique o app (passo 8).                                                                                                       |
| Cron responde `401`                                   | Falta o `CRON_SECRET` ou ele foi trocado sem redeploy.                                                                                                                                    |
| Login funciona, mas some depois de recarregar         | `BETTER_AUTH_URL` e `NEXT_PUBLIC_APP_URL` precisam ser **iguais** ao endereço que você está usando, com `https://`.                                                                       |

Ficou com dúvida em algum passo? Os detalhes de segurança de cada configuração estão em [`SECURITY.md`](SECURITY.md).
