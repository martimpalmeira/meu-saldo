import { Body, Container, Head, Hr, Html, Img, Preview, Section, Text } from "react-email"

export const BRAND = {
  primary: "#12805C",
  text: "#17201C",
  muted: "#5B6660",
  background: "#F7F8F6",
  border: "#E4E7E3",
}

const fontFamily =
  "'Plus Jakarta Sans', -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

export const styles = {
  heading: { color: BRAND.text, fontSize: "22px", fontWeight: 700, margin: "0 0 12px" },
  text: { color: BRAND.text, fontSize: "15px", lineHeight: "24px", margin: "0 0 16px" },
  muted: { color: BRAND.muted, fontSize: "13px", lineHeight: "20px", margin: "0 0 12px" },
  button: {
    backgroundColor: BRAND.primary,
    borderRadius: "8px",
    color: "#FFFFFF",
    display: "inline-block",
    fontSize: "15px",
    fontWeight: 600,
    padding: "12px 22px",
    textDecoration: "none",
  },
  link: { color: BRAND.primary, wordBreak: "break-all" as const },
}

/** Shared e-mail frame: logo, white card, footer. Legible without images. */
export function EmailLayout({
  preview,
  appUrl,
  children,
}: {
  preview: string
  appUrl: string
  children: React.ReactNode
}) {
  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: BRAND.background, fontFamily, margin: 0, padding: "24px 0" }}>
        <Container style={{ maxWidth: "520px", margin: "0 auto", padding: "0 16px" }}>
          <Section style={{ padding: "8px 0 20px" }}>
            <Img
              src={`${appUrl}/icons/icon-192.png`}
              width="36"
              height="36"
              alt="Meu Saldo"
              style={{ display: "inline-block", verticalAlign: "middle", borderRadius: "9px" }}
            />
            <Text
              style={{
                display: "inline-block",
                verticalAlign: "middle",
                margin: "0 0 0 10px",
                fontSize: "18px",
                fontWeight: 700,
                color: BRAND.text,
              }}
            >
              Meu Saldo
            </Text>
          </Section>
          <Section
            style={{
              backgroundColor: "#FFFFFF",
              border: `1px solid ${BRAND.border}`,
              borderRadius: "12px",
              padding: "28px 24px",
            }}
          >
            {children}
          </Section>
          <Hr style={{ borderColor: BRAND.border, margin: "24px 0 12px" }} />
          <Text style={{ ...styles.muted, textAlign: "center" as const }}>
            Você recebeu este e-mail porque tem uma conta no Meu Saldo. Nunca pedimos sua senha por
            e-mail.
          </Text>
        </Container>
      </Body>
    </Html>
  )
}
