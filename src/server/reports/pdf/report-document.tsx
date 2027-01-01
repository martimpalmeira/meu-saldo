import { Circle, Document, Page, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer"
import { LOGO } from "@/components/brand/logo-geometry"
import { formatCents } from "@/lib/money"
import { percentChange } from "@/lib/percent"
import { brDate } from "@/lib/export/csv"
import type { Report } from "@/server/reports/report"
import type { Insight } from "@/server/insights"
import { PdfDonut, PdfEvolution, type PdfSlice } from "./charts"
import { CATEGORY_HEX, FONT, PDF } from "./theme"

export type ReportPdfMeta = {
  userName: string
  /** Already formatted in the user's time zone, e.g. "13/12/2026 às 21:30". */
  generatedAt: string
}

const PAGE_PADDING = 40
const CONTENT_WIDTH = 595.28 - PAGE_PADDING * 2 // A4 width in points

const s = StyleSheet.create({
  page: {
    fontFamily: FONT,
    fontSize: 9.5,
    color: PDF.text,
    paddingTop: PAGE_PADDING,
    paddingHorizontal: PAGE_PADDING,
    paddingBottom: 64,
    backgroundColor: PDF.surface,
  },
  footer: {
    position: "absolute",
    left: PAGE_PADDING,
    right: PAGE_PADDING,
    bottom: 24,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.6,
    borderTopColor: PDF.border,
    paddingTop: 8,
    fontSize: 7.5,
    color: PDF.muted,
  },
  section: { marginBottom: 22 },
  h2: { fontSize: 13, fontWeight: 700, marginBottom: 4 },
  lead: { fontSize: 8.5, color: PDF.muted, marginBottom: 10 },
  row: { flexDirection: "row" },
  card: {
    flexGrow: 1,
    flexBasis: 0,
    borderWidth: 0.8,
    borderColor: PDF.border,
    borderRadius: 8,
    padding: 10,
  },
  cardLabel: { fontSize: 8, color: PDF.muted, marginBottom: 4 },
  cardValue: { fontSize: 14, fontWeight: 700 },
  cardNote: { fontSize: 7.5, color: PDF.muted, marginTop: 4 },
  th: {
    fontSize: 7.5,
    fontWeight: 600,
    color: PDF.muted,
    paddingBottom: 5,
    borderBottomWidth: 0.8,
    borderBottomColor: PDF.border,
  },
  td: { paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: PDF.border },
  num: { textAlign: "right" },
  swatch: { width: 7, height: 7, borderRadius: 2, marginRight: 6 },
  tag: {
    fontSize: 7,
    fontWeight: 700,
    paddingVertical: 2,
    paddingHorizontal: 5,
    borderRadius: 4,
    borderWidth: 0.8,
    marginRight: 8,
    width: 62,
    textAlign: "center",
  },
})

const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
const shortMonth = (month: string) => {
  const [y, m] = month.split("-")
  const label = MONTHS[Number(m) - 1] ?? m ?? ""
  return m === "01" ? `${label}/${y?.slice(2)}` : label
}

const pct = (value: number, digits = 0) =>
  `${value.toLocaleString("pt-BR", { maximumFractionDigits: digits, minimumFractionDigits: 0 })}%`

/** "↑ +18%" / "↓ −2%" / "novo": direction is always in the text, never only in the color. */
function ChangeText({
  value,
  goodWhenUp,
  empty = "novo",
}: {
  value: number | null
  goodWhenUp: boolean
  empty?: string
}) {
  if (value === null) return <Text style={{ color: PDF.muted }}>{empty}</Text>
  if (value === 0) return <Text style={{ color: PDF.muted }}>0%</Text>
  const up = value > 0
  const good = up === goodWhenUp
  return (
    <Text style={{ color: good ? PDF.positive : PDF.negative, fontWeight: 600 }}>
      {up ? "↑ +" : "↓ −"}
      {pct(Math.abs(value))}
    </Text>
  )
}

function Logo({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox={LOGO.viewBox}>
      <Path
        d={`M${LOGO.radius} 0 H${64 - LOGO.radius} A${LOGO.radius} ${LOGO.radius} 0 0 1 64 ${LOGO.radius} V${64 - LOGO.radius} A${LOGO.radius} ${LOGO.radius} 0 0 1 ${64 - LOGO.radius} 64 H${LOGO.radius} A${LOGO.radius} ${LOGO.radius} 0 0 1 0 ${64 - LOGO.radius} V${LOGO.radius} A${LOGO.radius} ${LOGO.radius} 0 0 1 ${LOGO.radius} 0 Z`}
        fill={LOGO.brand}
      />
      <Path
        d={LOGO.trend}
        stroke={LOGO.stroke}
        strokeWidth={LOGO.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Path
        d={LOGO.arrow}
        stroke={LOGO.stroke}
        strokeWidth={LOGO.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Circle
        cx={LOGO.coinCenter.cx}
        cy={LOGO.coinCenter.cy}
        r={LOGO.coinCenter.r}
        fill={LOGO.coin}
      />
    </Svg>
  )
}

function Wordmark({ size }: { size: number }) {
  return (
    <Text style={{ fontSize: size }}>
      <Text style={{ fontWeight: 500 }}>Meu </Text>
      <Text style={{ fontWeight: 700 }}>Saldo</Text>
    </Text>
  )
}

function Footer({ report, meta }: { report: Report; meta: ReportPdfMeta }) {
  return (
    <View style={s.footer} fixed>
      <Text>Meu Saldo · Relatório de {report.label}</Text>
      <Text
        render={({ pageNumber, totalPages }) =>
          `Gerado em ${meta.generatedAt} · Página ${pageNumber} de ${totalPages}`
        }
      />
    </View>
  )
}

function Section({
  title,
  lead,
  children,
  keepTogether = true,
}: {
  title: string
  lead?: string
  children: React.ReactNode
  keepTogether?: boolean
}) {
  return (
    <View style={s.section} wrap={!keepTogether}>
      <Text style={s.h2} minPresenceAhead={80}>
        {title}
      </Text>
      {lead ? <Text style={s.lead}>{lead}</Text> : null}
      {children}
    </View>
  )
}

function Cover({ report, meta }: { report: Report; meta: ReportPdfMeta }) {
  const sm = report.summary
  return (
    <Page size="A4" style={s.page}>
      <View style={[s.row, { alignItems: "center" }]}>
        <Logo size={34} />
        <View style={{ marginLeft: 10 }}>
          <Wordmark size={18} />
        </View>
      </View>
      <View style={{ marginTop: 170 }}>
        <Text style={{ fontSize: 10, fontWeight: 600, color: PDF.primary, letterSpacing: 1.5 }}>
          RELATÓRIO FINANCEIRO
        </Text>
        <Text style={{ fontSize: 34, fontWeight: 700, marginTop: 10 }}>{report.label}</Text>
        <Text style={{ fontSize: 11, color: PDF.muted, marginTop: 8 }}>
          {brDate(report.from)} a {brDate(report.to)} · comparado com {report.previousLabel}
        </Text>
        <Text style={{ fontSize: 11, color: PDF.muted, marginTop: 4 }}>
          Preparado para {meta.userName}
        </Text>
      </View>
      <View
        style={{
          marginTop: 56,
          backgroundColor: PDF.primarySoft,
          borderRadius: 12,
          padding: 18,
          flexDirection: "row",
          gap: 12,
        }}
      >
        {[
          { label: "Receitas", value: sm.income },
          { label: "Despesas", value: sm.expense },
          { label: "Resultado", value: sm.result },
        ].map((item) => (
          <View key={item.label} style={{ flexGrow: 1, flexBasis: 0 }}>
            <Text style={{ fontSize: 9, color: PDF.muted }}>{item.label}</Text>
            <Text style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
              {formatCents(item.value)}
            </Text>
          </View>
        ))}
      </View>
      <Footer report={report} meta={meta} />
    </Page>
  )
}

function Summary({ report }: { report: Report }) {
  const sm = report.summary
  const prevRate =
    sm.previous.income > 0n ? Number((sm.previous.result * 1000n) / sm.previous.income) / 10 : null
  const cards = [
    {
      label: "Receitas",
      value: formatCents(sm.income),
      change: percentChange(sm.income, sm.previous.income),
      goodWhenUp: true,
    },
    {
      label: "Despesas",
      value: formatCents(sm.expense),
      change: percentChange(sm.expense, sm.previous.expense),
      goodWhenUp: false,
    },
    {
      label: "Resultado",
      value: formatCents(sm.result),
      change: percentChange(sm.result, sm.previous.result),
      goodWhenUp: true,
      negative: sm.result < 0n,
    },
  ]
  return (
    <Section title="Resumo" lead={`Comparado com ${report.previousLabel}.`}>
      <View style={[s.row, { gap: 8 }]}>
        {cards.map((c) => (
          <View key={c.label} style={s.card}>
            <Text style={s.cardLabel}>{c.label}</Text>
            <Text style={[s.cardValue, c.negative ? { color: PDF.negative } : {}]}>{c.value}</Text>
            <Text style={s.cardNote}>
              <ChangeText
                value={c.change}
                goodWhenUp={c.goodWhenUp}
                empty="sem dados para comparar"
              />
            </Text>
          </View>
        ))}
        <View style={s.card}>
          <Text style={s.cardLabel}>Taxa de poupança</Text>
          <Text style={s.cardValue}>{sm.savingsRate === null ? "—" : pct(sm.savingsRate, 1)}</Text>
          <Text style={s.cardNote}>
            {prevRate === null ? "Resultado ÷ receitas" : `Antes: ${pct(prevRate, 1)}`}
          </Text>
        </View>
      </View>
    </Section>
  )
}

const INSIGHT_TAG: Record<Insight["kind"], { label: string; color: string }> = {
  positive: { label: "Boa notícia", color: PDF.positive },
  attention: { label: "Atenção", color: PDF.warning },
  tip: { label: "Dica", color: PDF.primary },
}

function Insights({ insights }: { insights: Insight[] }) {
  if (insights.length === 0) return null
  return (
    <Section title="O que chamou atenção">
      {insights.map((insight) => {
        const tag = INSIGHT_TAG[insight.kind]
        return (
          <View key={insight.id} style={[s.row, { alignItems: "flex-start", marginBottom: 7 }]}>
            <Text style={[s.tag, { color: tag.color, borderColor: tag.color }]}>{tag.label}</Text>
            <Text style={{ flex: 1, lineHeight: 1.4 }}>{insight.text}</Text>
          </View>
        )
      })}
    </Section>
  )
}

/** Keeps a category and its amount on the same line. */
const NBSP = "\u00a0"

const OTHER_COLOR = "#A3ACA7"

function Categories({ report }: { report: Report }) {
  const cats = report.categories
  if (cats.length === 0) return null
  const top = cats.slice(0, 5)
  const rest = cats.slice(5)
  const slices: PdfSlice[] = top.map((c) => ({
    label: c.name,
    cents: c.totalCents,
    color: CATEGORY_HEX[c.color] ?? OTHER_COLOR,
  }))
  if (rest.length > 0) {
    slices.push({
      label: `Outras (${rest.length})`,
      cents: rest.reduce((a, c) => a + c.totalCents, 0n),
      color: OTHER_COLOR,
    })
  }
  const total = report.summary.expense
  return (
    <>
      <Section
        title="Despesas por categoria"
        lead={`Onde foi o dinheiro e como cada categoria mudou desde ${report.previousLabel}.`}
      >
        <View style={[s.row, { alignItems: "center", gap: 24 }]}>
          <View style={{ width: 150, height: 150 }}>
            <PdfDonut slices={slices} />
            <View
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: 150,
                height: 150,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 7.5, color: PDF.muted }}>Total</Text>
              <Text style={{ fontSize: 11, fontWeight: 700 }}>{formatCents(total)}</Text>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            {slices.map((slice) => (
              <View key={slice.label} style={[s.row, { alignItems: "center", paddingVertical: 4 }]}>
                <View style={[s.swatch, { backgroundColor: slice.color }]} />
                <Text style={{ flex: 1 }}>{slice.label}</Text>
                <Text style={{ width: 80, textAlign: "right", fontWeight: 600 }}>
                  {formatCents(slice.cents)}
                </Text>
                <Text style={{ width: 40, textAlign: "right", color: PDF.muted }}>
                  {pct(total > 0n ? Number((slice.cents * 1000n) / total) / 10 : 0)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </Section>
      <Section title="Tabela de categorias" keepTogether={false}>
        <View style={s.row}>
          <Text style={[s.th, { flex: 1 }]}>Categoria</Text>
          <Text style={[s.th, s.num, { width: 90 }]}>Valor</Text>
          <Text style={[s.th, s.num, { width: 50 }]}>%</Text>
          <Text style={[s.th, s.num, { width: 90 }]}>vs anterior</Text>
        </View>
        {cats.map((c) => (
          <View key={c.id} wrap={false}>
            <View style={[s.row, s.td, { alignItems: "center" }]}>
              <View style={[s.row, { flex: 1, alignItems: "center" }]}>
                <View
                  style={[s.swatch, { backgroundColor: CATEGORY_HEX[c.color] ?? OTHER_COLOR }]}
                />
                <Text style={{ fontWeight: 600 }}>{c.name}</Text>
              </View>
              <Text style={[s.num, { width: 90, fontWeight: 600 }]}>
                {formatCents(c.totalCents)}
              </Text>
              <Text style={[s.num, { width: 50, color: PDF.muted }]}>{pct(c.share, 1)}</Text>
              <Text style={[s.num, { width: 90 }]}>
                <ChangeText value={c.change} goodWhenUp={false} />
              </Text>
            </View>
            {c.children.map((child) => (
              <View key={child.id} style={[s.row, s.td, { alignItems: "center" }]}>
                <Text style={{ flex: 1, paddingLeft: 13, color: PDF.muted }}>{child.name}</Text>
                <Text style={[s.num, { width: 90 }]}>{formatCents(child.totalCents)}</Text>
                <Text style={[s.num, { width: 50, color: PDF.muted }]}>{pct(child.share, 1)}</Text>
                <Text style={[s.num, { width: 90 }]}>
                  <ChangeText value={child.change} goodWhenUp={false} />
                </Text>
              </View>
            ))}
          </View>
        ))}
      </Section>
    </>
  )
}

/** Spending by account and card, each with what it was mostly spent on. */
function Sources({ report }: { report: Report }) {
  const { rows, split } = report.sources
  const spent = rows.filter((r) => r.totalCents > 0n)
  if (spent.length === 0) return null
  const lead = spent.some((r) => r.kind === "card")
    ? "De onde saiu o dinheiro. Compras no cartão entram no mês em que a fatura vence."
    : "De onde saiu o dinheiro."
  return (
    <Section title="Gastos por conta e cartão" lead={lead} keepTogether={false}>
      {split.cards > 0n && split.accounts > 0n ? (
        <Text style={{ marginBottom: 8 }}>
          No cartão de crédito:{" "}
          <Text style={{ fontWeight: 700 }}>
            {formatCents(split.cards)} ({pct(split.cardShare)})
          </Text>
          {"  ·  "}Direto das contas:{" "}
          <Text style={{ fontWeight: 700 }}>
            {formatCents(split.accounts)} ({pct(100 - split.cardShare)})
          </Text>
        </Text>
      ) : null}
      <View style={s.row}>
        <Text style={[s.th, { flex: 1 }]}>Conta ou cartão</Text>
        <Text style={[s.th, s.num, { width: 90 }]}>Gasto</Text>
        <Text style={[s.th, s.num, { width: 50 }]}>%</Text>
        <Text style={[s.th, s.num, { width: 90 }]}>vs anterior</Text>
      </View>
      {spent.map((r) => (
        <View key={r.id} style={[s.row, s.td]} wrap={false}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text>
              <Text style={{ fontWeight: 600 }}>{r.name}</Text>
              {r.kindLabel === r.name ? null : (
                <Text style={{ color: PDF.muted }}> · {r.kindLabel}</Text>
              )}
            </Text>
            <Text style={{ fontSize: 7.5, color: PDF.muted, marginTop: 2, lineHeight: 1.4 }}>
              {r.categories
                .slice(0, 4)
                .map((c) => `${c.name} ${formatCents(c.totalCents)}`.replace(/ /g, NBSP))
                .join("  ·  ")}
              {r.categories.length > 4 ? "  ·  e outras" : ""}
            </Text>
          </View>
          <Text style={[s.num, { width: 90, fontWeight: 600 }]}>{formatCents(r.totalCents)}</Text>
          <Text style={[s.num, { width: 50, color: PDF.muted }]}>{pct(r.share, 1)}</Text>
          <Text style={[s.num, { width: 90 }]}>
            <ChangeText value={r.change} goodWhenUp={false} />
          </Text>
        </View>
      ))}
    </Section>
  )
}

function Evolution({ report }: { report: Report }) {
  const points = report.evolution.map((p) => ({
    label: shortMonth(p.month),
    income: p.income,
    expense: p.expense,
  }))
  return (
    <Section title="Evolução" lead="Receitas e despesas nos últimos 12 meses.">
      <View style={[s.row, { gap: 14, marginBottom: 8 }]}>
        <View style={[s.row, { alignItems: "center" }]}>
          <View style={[s.swatch, { backgroundColor: PDF.income }]} />
          <Text>Receitas (barra cheia)</Text>
        </View>
        <View style={[s.row, { alignItems: "center" }]}>
          <View
            style={[
              s.swatch,
              { backgroundColor: PDF.expenseSoft, borderWidth: 0.8, borderColor: PDF.expense },
            ]}
          />
          <Text>Despesas (barra clara)</Text>
        </View>
      </View>
      <PdfEvolution points={points} width={CONTENT_WIDTH} />
    </Section>
  )
}

function Budgets({ report }: { report: Report }) {
  if (report.budgets.length === 0) return null
  return (
    <Section title="Orçamento × realizado" lead="Quanto foi gasto de cada limite no período.">
      {report.budgets.map((b) => {
        const percent = b.budgetCents > 0n ? Number((b.spentCents * 1000n) / b.budgetCents) / 10 : 0
        const color = percent > 100 ? PDF.negative : percent >= 80 ? PDF.warning : PDF.primary
        return (
          <View key={b.id} style={{ marginBottom: 8 }} wrap={false}>
            <View style={[s.row, { marginBottom: 3 }]}>
              <Text style={{ flex: 1, fontWeight: 600 }}>{b.name}</Text>
              <Text>
                {formatCents(b.spentCents)}
                <Text style={{ color: PDF.muted }}> de {formatCents(b.budgetCents)} · </Text>
                <Text style={{ fontWeight: 700, color }}>
                  {pct(percent)}
                  {percent > 100 ? " (passou)" : ""}
                </Text>
              </Text>
            </View>
            <View style={{ height: 6, backgroundColor: PDF.border, borderRadius: 3 }}>
              <View
                style={{
                  width: `${Math.min(percent, 100)}%`,
                  height: 6,
                  backgroundColor: color,
                  borderRadius: 3,
                }}
              />
            </View>
          </View>
        )
      })}
    </Section>
  )
}

function TopExpenses({ report }: { report: Report }) {
  if (report.topExpenses.length === 0) return null
  return (
    <Section
      title="Maiores despesas"
      lead="As 10 maiores do período (parcelas contam uma a uma)."
      keepTogether={false}
    >
      <View style={s.row}>
        <Text style={[s.th, { width: 18 }]}>#</Text>
        <Text style={[s.th, { width: 58 }]}>Data</Text>
        <Text style={[s.th, { flex: 1 }]}>Descrição</Text>
        <Text style={[s.th, { width: 110 }]}>Categoria</Text>
        <Text style={[s.th, s.num, { width: 80 }]}>Valor</Text>
      </View>
      {report.topExpenses.map((t, i) => (
        <View key={t.id} style={[s.row, s.td]} wrap={false}>
          <Text style={{ width: 18, color: PDF.muted }}>{i + 1}</Text>
          <Text style={{ width: 58, color: PDF.muted }}>{brDate(t.date)}</Text>
          <View style={{ flex: 1, paddingRight: 6 }}>
            <Text style={{ fontWeight: 600 }}>
              {t.description || t.categoryName || "Sem descrição"}
              {t.installmentTotal ? ` (${t.installmentNumber}/${t.installmentTotal})` : ""}
            </Text>
            <Text style={{ fontSize: 7.5, color: PDF.muted }}>
              {t.accountName ?? t.cardName ?? ""}
            </Text>
          </View>
          <Text style={{ width: 110, color: PDF.muted }}>{t.categoryName ?? "Sem categoria"}</Text>
          <Text style={[s.num, { width: 80, fontWeight: 600 }]}>{formatCents(t.amountCents)}</Text>
        </View>
      ))}
    </Section>
  )
}

/** The report PDF (spec 8.4). Pure: everything comes from `getReport`. */
export function ReportDocument({ report, meta }: { report: Report; meta: ReportPdfMeta }) {
  return (
    <Document
      title={`Meu Saldo · Relatório de ${report.label}`}
      author="Meu Saldo"
      subject={`Relatório financeiro de ${report.label}`}
      creator="Meu Saldo"
      producer="Meu Saldo"
      language="pt-BR"
    >
      <Cover report={report} meta={meta} />
      <Page size="A4" style={s.page}>
        {report.hasData ? (
          <>
            <Summary report={report} />
            <Insights insights={report.insights} />
            <Evolution report={report} />
            <Categories report={report} />
            <Sources report={report} />
            <Budgets report={report} />
            <TopExpenses report={report} />
          </>
        ) : (
          <View style={{ marginTop: 120, alignItems: "center" }}>
            <Text style={{ fontSize: 14, fontWeight: 700 }}>Nada neste período</Text>
            <Text style={{ color: PDF.muted, marginTop: 6 }}>
              Não houve receitas nem despesas entre {brDate(report.from)} e {brDate(report.to)}.
            </Text>
          </View>
        )}
        <Footer report={report} meta={meta} />
      </Page>
    </Document>
  )
}
