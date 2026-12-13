import { Button, Heading, Link, Section, Text } from "react-email"
import { EmailLayout, styles } from "./layout"

export type ActionEmailProps = {
  appUrl: string
  preview: string
  title: string
  paragraphs: string[]
  action?: { label: string; url: string }
  footnote?: string
}

/** Generic transactional e-mail: title, paragraphs, optional button with a fallback link. */
export function ActionEmail({
  appUrl,
  preview,
  title,
  paragraphs,
  action,
  footnote,
}: ActionEmailProps) {
  return (
    <EmailLayout preview={preview} appUrl={appUrl}>
      <Heading as="h1" style={styles.heading}>
        {title}
      </Heading>
      {paragraphs.map((p) => (
        <Text key={p} style={styles.text}>
          {p}
        </Text>
      ))}
      {action ? (
        <>
          <Section style={{ margin: "8px 0 20px" }}>
            <Button href={action.url} style={styles.button}>
              {action.label}
            </Button>
          </Section>
          <Text style={styles.muted}>
            Se o botão não funcionar, copie e cole este endereço no navegador:{" "}
            <Link href={action.url} style={styles.link}>
              {action.url}
            </Link>
          </Text>
        </>
      ) : null}
      {footnote ? <Text style={styles.muted}>{footnote}</Text> : null}
    </EmailLayout>
  )
}

export default function Preview() {
  return (
    <ActionEmail
      appUrl="http://localhost:3000"
      preview="Confirme seu e-mail"
      title="Confirme seu e-mail"
      paragraphs={["Olá, Ana! Falta só um passo para começar a usar o Meu Saldo."]}
      action={{
        label: "Confirmar e-mail",
        url: "http://localhost:3000/api/auth/verify-email?token=x",
      }}
      footnote="O link vale por 1 hora."
    />
  )
}
