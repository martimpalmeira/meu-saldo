import type { ActionEmailProps } from "@/emails/action-email"

type Msg = Omit<ActionEmailProps, "appUrl"> & { subject: string }

const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || "olá"
const greet = (name: string | null | undefined) =>
  name?.trim() ? `Olá, ${firstName(name)}!` : "Olá!"

const formatWhen = (date: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(date)

/** All transactional e-mails, in Brazilian Portuguese. Pure: easy to test and preview. */
export const emailMessages = {
  verifyEmail: (p: { name: string; url: string }): Msg => ({
    subject: "Confirme seu e-mail no Meu Saldo",
    preview: "Falta só um passo para começar.",
    title: "Confirme seu e-mail",
    paragraphs: [
      greet(p.name),
      "Falta só um passo para começar a organizar suas finanças. Toque no botão abaixo para confirmar que este e-mail é seu.",
    ],
    action: { label: "Confirmar e-mail", url: p.url },
    footnote: "O link vale por 1 hora. Se você não criou uma conta, pode ignorar esta mensagem.",
  }),

  existingAccount: (p: { name: string; url: string }): Msg => ({
    subject: "Você já tem uma conta no Meu Saldo",
    preview: "Alguém tentou criar uma conta com este e-mail.",
    title: "Você já tem uma conta",
    paragraphs: [
      greet(p.name),
      "Alguém tentou criar uma nova conta no Meu Saldo usando este e-mail. Como você já tem cadastro, nada foi alterado.",
      "Se foi você, é só entrar. Se esqueceu a senha, dá para criar uma nova na tela de entrada.",
    ],
    action: { label: "Entrar no Meu Saldo", url: p.url },
    footnote: "Se não foi você, pode ignorar esta mensagem: sua conta continua protegida.",
  }),

  resetPassword: (p: { name: string; url: string }): Msg => ({
    subject: "Redefina sua senha do Meu Saldo",
    preview: "Recebemos um pedido para trocar sua senha.",
    title: "Vamos criar uma nova senha?",
    paragraphs: [
      greet(p.name),
      "Recebemos um pedido para redefinir a senha da sua conta. Toque no botão abaixo para escolher uma nova.",
    ],
    action: { label: "Criar nova senha", url: p.url },
    footnote:
      "O link vale por 1 hora e só pode ser usado uma vez. Se você não pediu, ignore este e-mail: sua senha atual continua valendo.",
  }),

  passwordChanged: (p: { name: string; when: Date; supportUrl: string }): Msg => ({
    subject: "Sua senha do Meu Saldo foi alterada",
    preview: "Aviso de segurança da sua conta.",
    title: "Sua senha foi alterada",
    paragraphs: [
      greet(p.name),
      `A senha da sua conta foi alterada em ${formatWhen(p.when)}. Por segurança, encerramos os acessos nos outros aparelhos.`,
      "Se foi você, está tudo certo. Se não reconhece essa alteração, redefina sua senha agora.",
    ],
    action: { label: "Redefinir minha senha", url: p.supportUrl },
  }),

  twoFactorDisabled: (p: { name: string; when: Date; securityUrl: string }): Msg => ({
    subject: "A verificação em duas etapas foi desativada",
    preview: "Aviso de segurança da sua conta.",
    title: "Verificação em duas etapas desativada",
    paragraphs: [
      greet(p.name),
      `A verificação em duas etapas da sua conta foi desativada em ${formatWhen(p.when)}.`,
      "Se foi você, tudo certo. Se não reconhece essa alteração, troque sua senha e ative a verificação novamente.",
    ],
    action: { label: "Revisar segurança da conta", url: p.securityUrl },
  }),

  newLogin: (p: {
    name: string
    when: Date
    device: string
    location: string | null
    securityUrl: string
  }): Msg => ({
    subject: "Novo acesso à sua conta do Meu Saldo",
    preview: `Acesso pelo ${p.device}.`,
    title: "Novo acesso à sua conta",
    paragraphs: [
      greet(p.name),
      `Percebemos um acesso à sua conta em um aparelho que ainda não conhecíamos: ${p.device}${
        p.location ? `, perto de ${p.location}` : ""
      }, em ${formatWhen(p.when)}.`,
      "Se foi você, não precisa fazer nada. Se não reconhece este acesso, encerre a sessão e troque sua senha.",
    ],
    action: { label: "Ver acessos da conta", url: p.securityUrl },
  }),
  confirmEmailChange: (p: { name: string; newEmail: string; url: string }): Msg => ({
    subject: "Confirme a troca do seu e-mail no Meu Saldo",
    preview: "Alguém pediu para trocar o e-mail da sua conta.",
    title: "Trocar o e-mail da conta?",
    paragraphs: [
      greet(p.name),
      `Recebemos um pedido para trocar o e-mail da sua conta para ${p.newEmail}.`,
      "Se foi você, toque no botão abaixo. Depois, enviaremos um link para o novo endereço para concluir a troca.",
    ],
    action: { label: "Confirmar a troca", url: p.url },
    footnote:
      "O link vale por 1 hora. Se não foi você, ignore este e-mail e troque sua senha: seu e-mail atual continua valendo.",
  }),

  confirmNewEmail: (p: { name: string; url: string }): Msg => ({
    subject: "Confirme seu novo e-mail no Meu Saldo",
    preview: "Último passo para trocar o e-mail da conta.",
    title: "Confirme seu novo e-mail",
    paragraphs: [
      greet(p.name),
      "Falta só um passo: toque no botão abaixo para que este passe a ser o e-mail da sua conta no Meu Saldo.",
    ],
    action: { label: "Confirmar novo e-mail", url: p.url },
    footnote: "O link vale por 1 hora. Se você não pediu essa troca, pode ignorar esta mensagem.",
  }),
}
