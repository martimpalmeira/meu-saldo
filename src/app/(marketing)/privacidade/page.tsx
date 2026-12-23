import type { Metadata } from "next"
import Link from "next/link"
import { ContactLine, LegalPage, type LegalSection } from "@/components/marketing/legal-page"
import { LEGAL } from "@/lib/legal"

export const metadata: Metadata = {
  title: "Política de Privacidade",
  description:
    "Quais dados o Meu Saldo guarda, para quê, com quem compartilha e como você controla tudo (LGPD).",
  alternates: { canonical: "/privacidade" },
}

const PROVIDERS = [
  ["Vercel", "hospedagem do app"],
  ["Neon", "banco de dados onde ficam as suas informações"],
  [
    "Upstash",
    "limite de tentativas contra ataques (guarda por poucos minutos um identificador da conexão)",
  ],
  ["Resend", "envio dos e-mails do app (confirmação, recuperação de senha e avisos)"],
  ["Google", "só se você escolher entrar com a conta Google: recebemos nome, e-mail e foto"],
  [
    "Have I Been Pwned",
    "confere se uma senha já apareceu em vazamentos. Enviamos só um pedaço de um código gerado a partir dela, nunca a senha",
  ],
] as const

const SECTIONS: LegalSection[] = [
  {
    id: "quem",
    title: "Quem cuida dos seus dados",
    body: (
      <p>
        {LEGAL.controller
          ? `${LEGAL.controller} é quem responde pelo tratamento dos seus dados pessoais no Meu Saldo (o "controlador", na Lei Geral de Proteção de Dados, a LGPD).`
          : `O responsável pelo Meu Saldo é quem responde pelo tratamento dos seus dados pessoais (o "controlador", na Lei Geral de Proteção de Dados, a LGPD).`}{" "}
        Para qualquer pedido sobre os seus dados, fale com a gente <ContactLine />.
      </p>
    ),
  },
  {
    id: "quais",
    title: "Quais dados guardamos",
    body: (
      <>
        <ul>
          <li>
            <strong>Cadastro:</strong> nome, e-mail e, se entrar com o Google, a sua foto. A senha é
            guardada só de forma embaralhada (hash): nem nós conseguimos lê-la.
          </li>
          <li>
            <strong>O que você registra:</strong> contas, cartões, lançamentos, categorias,
            orçamentos, metas, recorrências e preferências.
          </li>
          <li>
            <strong>Segurança:</strong> data dos acessos, endereço IP, navegador, tipo de aparelho e
            cidade aproximada de cada entrada, além das sessões abertas.
          </li>
        </ul>
        <p>
          <strong>Não pedimos</strong> CPF, dados bancários, número de cartão nem senha do banco. E
          não usamos ferramentas de anúncios ou de rastreamento.
        </p>
      </>
    ),
  },
  {
    id: "para-que",
    title: "Para que usamos (e com qual base legal)",
    body: (
      <ul>
        <li>
          <strong>Fazer o app funcionar para você</strong>: mostrar saldos, relatórios, alertas e
          enviar os e-mails da sua conta. Base legal: execução do contrato (art. 7º, V, da LGPD).
        </li>
        <li>
          <strong>Proteger a sua conta</strong>: detectar acessos estranhos, bloquear ataques e
          mostrar o histórico em Configurações › Segurança. Base legal: legítimo interesse e
          proteção do titular (art. 7º, IX).
        </li>
        <li>
          <strong>Cumprir a lei</strong>: o Marco Civil da Internet exige guardar registros de
          acesso por 6 meses. Base legal: obrigação legal (art. 7º, II).
        </li>
      </ul>
    ),
  },
  {
    id: "compartilhamento",
    title: "Com quem compartilhamos",
    body: (
      <>
        <p>
          <strong>Nunca vendemos nem alugamos os seus dados.</strong> Para o app funcionar, contamos
          com estes fornecedores, que só podem usar os dados para prestar o serviço:
        </p>
        <ul>
          {PROVIDERS.map(([name, use]) => (
            <li key={name}>
              <strong>{name}</strong>: {use}.
            </li>
          ))}
        </ul>
        <p>
          Alguns deles mantêm servidores fora do Brasil (por exemplo, nos Estados Unidos). Essa
          transferência segue o art. 33 da LGPD, com as garantias contratuais de proteção de dados
          de cada fornecedor. Também podemos entregar dados a autoridades quando a lei ou uma ordem
          judicial exigir.
        </p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Cookies e dados no seu aparelho",
    body: (
      <>
        <p>Usamos só o essencial, por isso não há aviso de cookies:</p>
        <ul>
          <li>um cookie de sessão, que mantém você conectado com segurança;</li>
          <li>o tema escolhido (claro ou escuro) e se você dispensou o convite para instalar;</li>
          <li>
            arquivos do próprio app (visual, fontes e ícones), para ele abrir mais rápido.{" "}
            <strong>
              Seus saldos e os lançamentos já enviados nunca ficam guardados no aparelho.
            </strong>
          </li>
          <li>
            para você poder lançar sem internet: os nomes das suas contas, cartões e categorias
            (apagados quando você sai da conta) e os lançamentos feitos sem conexão, só até eles
            serem enviados.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: "seguranca",
    title: "Como protegemos",
    body: (
      <ul>
        <li>Conexão sempre criptografada (HTTPS) e senhas guardadas com hash.</li>
        <li>Verificação em duas etapas opcional, com códigos de recuperação.</li>
        <li>Cada pessoa só enxerga os próprios dados; o banco recusa vínculos entre contas.</li>
        <li>Limite de tentativas contra ataques e aviso de senhas que já vazaram.</li>
        <li>Os registros técnicos do app não contêm valores, lançamentos nem senhas.</li>
      </ul>
    ),
  },
  {
    id: "prazos",
    title: "Por quanto tempo guardamos",
    body: (
      <ul>
        <li>Enquanto a sua conta existir.</li>
        <li>
          Um lançamento excluído pode ser recuperado por 1 dia e, depois disso, é apagado de vez.
        </li>
        <li>
          Ao excluir a conta, todos os seus dados são apagados na hora. As cópias de segurança do
          banco de dados são substituídas automaticamente em poucos dias.
        </li>
        <li>
          Registros de segurança (data, IP e aparelho dos acessos) ficam {LEGAL.securityLogMonths}{" "}
          meses e depois são apagados. O registro de que uma conta foi excluída segue a mesma regra
          e não contém nenhum dado financeiro.
        </li>
      </ul>
    ),
  },
  {
    id: "direitos",
    title: "Seus direitos (e como exercer)",
    body: (
      <>
        <p>A LGPD (art. 18) garante a você, e quase tudo dá para fazer sozinho no app:</p>
        <ul>
          <li>
            <strong>Acesso e portabilidade:</strong> baixe todos os seus dados (JSON e planilhas
            CSV) em <strong>Configurações › Dados</strong>.
          </li>
          <li>
            <strong>Correção:</strong> edite o perfil em Configurações › Perfil e qualquer registro
            direto na tela dele.
          </li>
          <li>
            <strong>Eliminação:</strong> exclua a conta em Configurações › Dados.
          </li>
          <li>
            <strong>Informação:</strong> saber com quem compartilhamos (seção 4) e pedir
            esclarecimentos <ContactLine />.
          </li>
          <li>
            <strong>Oposição e revisão:</strong> discordar de um tratamento ou pedir revisão.
            Respondemos em até 15 dias.
          </li>
        </ul>
        <p>
          Se achar que os seus direitos não foram respeitados, você também pode reclamar à
          Autoridade Nacional de Proteção de Dados (ANPD), em{" "}
          <a href="https://www.gov.br/anpd" rel="noopener noreferrer" target="_blank">
            gov.br/anpd
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: "idade",
    title: "Idade mínima",
    body: (
      <p>
        O Meu Saldo é feito para maiores de {LEGAL.minimumAge} anos. Não coletamos de propósito
        dados de crianças e adolescentes; se isso acontecer, apagamos a conta.
      </p>
    ),
  },
  {
    id: "mudancas",
    title: "Mudanças nesta política",
    body: (
      <p>
        Se mudarmos algo importante, avisaremos por e-mail ou no app antes de a mudança valer. Veja
        também os <Link href="/termos">Termos de Uso</Link>.
      </p>
    ),
  },
]

export default function PrivacidadePage() {
  return (
    <LegalPage
      title="Política de Privacidade"
      summary={
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li>Guardamos só o necessário para o app funcionar e proteger a sua conta.</li>
          <li>Não vendemos dados, não mostramos anúncios e não pedimos senha do banco.</li>
          <li>
            Seus saldos e o seu histórico nunca ficam salvos no aparelho; só o que você lança sem
            internet, até ser enviado.
          </li>
          <li>Baixe ou apague tudo quando quiser, em Configurações › Dados.</li>
        </ul>
      }
      sections={SECTIONS}
    />
  )
}
