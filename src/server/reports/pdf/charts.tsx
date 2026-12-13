import { Circle, G, Line, Path, Rect, Svg, Text as SvgText } from "@react-pdf/renderer"
import { FONT, PDF } from "./theme"

export type PdfSlice = { label: string; cents: bigint; color: string }

const polar = (cx: number, cy: number, r: number, angle: number) => ({
  x: cx + r * Math.cos(angle - Math.PI / 2),
  y: cy + r * Math.sin(angle - Math.PI / 2),
})

/** Donut of expense categories, clockwise from the top, with a 2pt gap between slices. */
export function PdfDonut({ slices, size = 150 }: { slices: PdfSlice[]; size?: number }) {
  const total = slices.reduce((a, s) => a + Number(s.cents), 0)
  const thickness = size * 0.17
  const r = size / 2 - thickness / 2
  const c = size / 2
  if (total <= 0) return null
  if (slices.length === 1) {
    return (
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={c} cy={c} r={r} stroke={slices[0]!.color} strokeWidth={thickness} fill="none" />
      </Svg>
    )
  }
  const gap = 2 / r // 2pt of arc between slices
  const arcs = donutArcs(slices, total, gap)
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {arcs.map(({ slice, a0, a1 }) => {
        const p0 = polar(c, c, r, a0)
        const p1 = polar(c, c, r, a1)
        const large = a1 - a0 > Math.PI ? 1 : 0
        return (
          <Path
            key={slice.label}
            d={`M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`}
            stroke={slice.color}
            strokeWidth={thickness}
            fill="none"
          />
        )
      })}
    </Svg>
  )
}

/** Start and end angles (radians, clockwise from the top) of each slice, minus the gap. */
function donutArcs(slices: PdfSlice[], total: number, gap: number) {
  const ends = slices.reduce<number[]>((acc, s) => {
    acc.push((acc.at(-1) ?? 0) + (Number(s.cents) / total) * Math.PI * 2)
    return acc
  }, [])
  return slices.map((slice, i) => {
    const start = i === 0 ? 0 : ends[i - 1]!
    const end = ends[i]!
    return {
      slice,
      a0: start + gap / 2,
      a1: Math.max(end - gap / 2, start + gap / 2 + 0.001),
    }
  })
}

/** Short money for axes: "R$ 2,5 mil", "R$ 800". */
export function axisMoney(cents: number) {
  const reais = Math.abs(cents / 100)
  const sign = cents < 0 ? "−" : ""
  if (reais >= 1000) {
    return `${sign}R$ ${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
  }
  return `${sign}R$ ${Math.round(reais).toLocaleString("pt-BR")}`
}

/** A "nice" axis maximum (1, 2, 2.5 or 5 × 10^n) and its 4 steps. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1, 2, 3, 4].map((i) => i * 2500)
  const raw = max / 4
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw
  return [0, 1, 2, 3, 4].map((i) => i * step)
}

export type PdfEvolutionPoint = { label: string; income: bigint; expense: bigint }

/** Grouped income/expense bars per month. Income solid, expense light with an outline. */
export function PdfEvolution({
  points,
  width,
  height = 170,
}: {
  points: PdfEvolutionPoint[]
  width: number
  height?: number
}) {
  const axis = 52
  const bottom = 18
  const plotW = width - axis
  const plotH = height - bottom - 6
  const max = Math.max(1, ...points.flatMap((p) => [Number(p.income), Number(p.expense)]))
  const ticks = niceTicks(max)
  const top = ticks[ticks.length - 1]!
  const y = (v: number) => 6 + plotH - (v / top) * plotH
  const slot = plotW / points.length
  const bar = Math.min(12, slot * 0.32)
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {ticks.map((t) => (
        <G key={t}>
          <Line x1={axis} x2={width} y1={y(t)} y2={y(t)} stroke={PDF.border} strokeWidth={0.6} />
          <SvgText
            x={axis - 6}
            y={y(t) + 2.5}
            textAnchor="end"
            style={{ fontFamily: FONT, fontSize: 7 }}
            fill={PDF.muted}
          >
            {axisMoney(t)}
          </SvgText>
        </G>
      ))}
      {points.map((p, i) => {
        const cx = axis + slot * i + slot / 2
        const hi = (Number(p.income) / top) * plotH
        const he = (Number(p.expense) / top) * plotH
        return (
          <G key={p.label}>
            {hi > 0 ? (
              <Rect x={cx - bar - 1} y={y(0) - hi} width={bar} height={hi} fill={PDF.income} />
            ) : null}
            {he > 0 ? (
              <Rect
                x={cx + 1}
                y={y(0) - he + 0.4}
                width={bar - 0.8}
                height={he - 0.4}
                fill={PDF.expenseSoft}
                stroke={PDF.expense}
                strokeWidth={0.8}
              />
            ) : null}
            <SvgText
              x={cx}
              y={height - 4}
              textAnchor="middle"
              style={{ fontFamily: FONT, fontSize: 7 }}
              fill={PDF.muted}
            >
              {p.label}
            </SvgText>
          </G>
        )
      })}
    </Svg>
  )
}
