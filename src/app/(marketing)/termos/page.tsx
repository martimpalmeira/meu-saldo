import type { Metadata } from "next"
import Link from "next/link"
import { ContactLine, LegalPage, type LegalSection } from "@/components/marketing/legal-page"
import { LEGAL } from "@/lib/legal"

export const metadata: Metadata = {
  title: "Termos de Uso",
  description: "As regras para usar o Meu Saldo, explicadas em português claro.",
  alternates: { canonical: "/termos" },
}

const SECTIONS: LegalSection[] = [
  {
    id: "sobre",
    title: "O que é o Meu Saldo",
    body: (
      <>
        <p>
          O Meu Saldo é um aplicativo gratuito para organizar as suas finanças pessoais: você
          registra receitas, despesas, contas, cartões, orçamentos e metas, e ele mostra resumos,
          relatórios e alertas.
          {LEGAL.controller ? ` O serviço é oferecido por ${LEGAL.controller}.` : ""}
        </p>
        <p>
          Ao criar uma conta ou usar o app, você concorda com estes Termos e com a{" "}
          <Link href="/privacidade">Política de Privacidade</Link>. Se não concordar, não use o
          serviço.
        </p>
      </>
    ),
  },
  {
    id: "o-que-nao-e",
    title: "O que o Meu Saldo não é",
    body: (
      <ul>
        <li>
          <strong>Não é um banco</strong> e não movimenta dinheiro: nenhum pagamento, transferência
          ou investimento acontece pelo app.
        </li>
        <li>
          <strong>Não se conecta ao seu banco</strong> nem pede senhas bancárias. Os números
          mostrados vêm só do que você registra, então a precisão depende desses registros.
        </li>
        <li>
          <strong>Não é consultoria financeira.</strong> Dicas, sugestões de orçamento e alertas são
          automáticos e servem de apoio. As decisões sobre o seu dinheiro são suas.
        </li>
      </ul>
    ),
  },
  {
    id: "conta",
    title: "Sua conta",
    body: (
      <ul>
        <li>O Meu Saldo é para pessoas com {LEGAL.minimumAge} anos ou mais.</li>
        <li>
          Use um e-mail válido e uma senha só sua. Recomendamos ativar a verificação em duas etapas
          em <strong>Configurações › Segurança</strong>.
        </li>
        <li>
          Você é responsável pelo que acontece na sua conta. Se perceber um acesso estranho, encerre
          as sessões em Configurações › Segurança e troque a senha.
        </li>
        <li>Cada conta é individual. Não crie contas em nome de outras pessoas.</li>
      </ul>
    ),
  },
  {
    id: "uso",
    title: "Uso permitido",
    body: (
      <>
        <p>Para manter o serviço seguro para todo mundo, não é permitido:</p>
        <ul>
          <li>tentar acessar dados de outras pessoas ou burlar as proteções do app;</li>
          <li>sobrecarregar o serviço com acessos automatizados (robôs, raspagem de dados);</li>
          <li>usar o app para atividades ilegais, como lavagem de dinheiro ou fraude;</li>
          <li>copiar, revender ou redistribuir o app ou a sua marca.</li>
        </ul>
      </>
    ),
  },
  {
    id: "seus-dados",
    title: "Seus dados são seus",
    body: (
      <>
        <p>
          Tudo o que você registra continua sendo seu. Usamos esses dados só para fazer o app
          funcionar para você, como explica a{" "}
          <Link href="/privacidade">Política de Privacidade</Link>. Não vendemos dados e não
          exibimos anúncios.
        </p>
        <p>
          Você pode baixar uma cópia completa (JSON e planilhas CSV) ou excluir a conta a qualquer
          momento em <strong>Configurações › Dados</strong>.
        </p>
      </>
    ),
  },
  {
    id: "disponibilidade",
    title: "Disponibilidade e mudanças no app",
    body: (
      <>
        <p>
          Trabalhamos para o app estar sempre no ar, mas ele pode ficar indisponível em manutenções
          ou falhas de fornecedores. Como é um serviço gratuito, recursos podem mudar, ser incluídos
          ou retirados.
        </p>
        <p>
          Se um dia o Meu Saldo for encerrado, avisaremos com pelo menos 30 dias de antecedência
          para você baixar os seus dados. Também vale guardar uma cópia de vez em quando.
        </p>
      </>
    ),
  },
  {
    id: "responsabilidade",
    title: "Responsabilidades",
    body: (
      <p>
        Fazemos o possível para que os cálculos estejam corretos e os dados, protegidos. Na medida
        permitida pela lei, não respondemos por decisões financeiras tomadas com base no app, nem
        por informações registradas de forma incorreta. Nada nestes Termos limita os seus direitos
        como consumidor previstos no Código de Defesa do Consumidor.
      </p>
    ),
  },
  {
    id: "encerramento",
    title: "Encerramento da conta",
    body: (
      <p>
        Você pode excluir a sua conta quando quiser, e todos os seus dados são apagados. Podemos
        suspender ou encerrar contas que violem estes Termos. Quando possível, avisaremos antes e
        explicaremos o motivo.
      </p>
    ),
  },
  {
    id: "mudancas",
    title: "Mudanças nestes Termos",
    body: (
      <p>
        Se mudarmos algo importante, avisaremos por e-mail ou no app pelo menos 15 dias antes. A
        data da última atualização fica sempre no topo desta página.
      </p>
    ),
  },
  {
    id: "lei",
    title: "Lei aplicável",
    body: (
      <p>
        Estes Termos seguem as leis do Brasil. Qualquer disputa pode ser resolvida no foro da sua
        cidade, como garante o Código de Defesa do Consumidor.
      </p>
    ),
  },
  {
    id: "contato",
    title: "Fale com a gente",
    body: (
      <p>
        Dúvidas sobre estes Termos? Fale com a gente <ContactLine />.
      </p>
    ),
  },
]

export default function TermosPage() {
  return (
    <LegalPage
      title="Termos de Uso"
      summary={
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li>O Meu Saldo é gratuito, sem anúncios, e serve para organizar as suas finanças.</li>
          <li>Ele não é banco, não movimenta dinheiro e não pede senha do banco.</li>
          <li>Os dados são seus: baixe uma cópia ou exclua a conta quando quiser.</li>
          <li>Use com responsabilidade e mantenha a sua senha segura.</li>
        </ul>
      }
      sections={SECTIONS}
    />
  )
}
