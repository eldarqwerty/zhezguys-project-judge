import { CATEGORIES } from '../lib/rubric'
import type { CategoryId } from '../lib/types'

/** Radar of the five rubric categories. Each axis is 0–8 (two rows × 4). */
export function Radar({ values, size = 320, grow = false }: { values: Record<CategoryId, number>; size?: number; grow?: boolean }) {
  const W = 520
  const H = 420
  const c = W / 2
  const cy = H / 2 + 6
  const R = 124
  const MAX = 8
  const n = CATEGORIES.length
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const pt = (i: number, v: number) => {
    const r = (Math.max(0, Math.min(MAX, v)) / MAX) * R
    return [c + r * Math.cos(angle(i)), cy + r * Math.sin(angle(i))] as const
  }
  const ring = (v: number) => CATEGORIES.map((_, i) => pt(i, v).join(',')).join(' ')
  const poly = CATEGORIES.map((cat, i) => pt(i, values[cat.id]).join(',')).join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={size} height={(size * H) / W} className="mx-auto max-w-full" role="img"
      aria-label={CATEGORIES.map((cat) => `${cat.name} ${values[cat.id]}/8`).join(', ')}>
      {[2, 4, 6, 8].map((v) => (
        <polygon key={v} points={ring(v)} fill="none" className="stroke-line" strokeWidth={v === 8 ? 1.5 : 1} />
      ))}
      {CATEGORIES.map((_, i) => {
        const [x, y] = pt(i, MAX)
        return <line key={i} x1={c} y1={cy} x2={x} y2={y} className="stroke-line" />
      })}
      {/* "Accomplished" line: 3 + 3 = 6 per category */}
      <polygon points={ring(6)} fill="none" stroke="#60A5FA" strokeWidth={1.25} strokeDasharray="4 4" />
      {/* The team's shape; on a fresh report it grows out of the centre once */}
      <g className={grow ? 'radar-grow' : undefined} style={grow ? { transformOrigin: `${c}px ${cy}px` } : undefined}>
        <polygon points={poly} fill="#0047AB" fillOpacity={0.22} stroke="#0047AB" strokeWidth={2.5} strokeLinejoin="round" className="dark:[stroke:#60A5FA] dark:[fill:#60A5FA]" />
        {CATEGORIES.map((cat, i) => {
          const [x, y] = pt(i, values[cat.id])
          return <circle key={cat.id} cx={x} cy={y} r={4.5} fill="#0047AB" className="dark:[fill:#60A5FA]" />
        })}
      </g>
      {CATEGORIES.map((cat, i) => {
        const a = angle(i)
        const lx = c + (R + 30) * Math.cos(a)
        const ly = cy + (R + 30) * Math.sin(a) - (Math.sin(a) < -0.9 ? 12 : 0)
        const anchor = Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end'
        return (
          <text key={cat.id} x={lx} y={ly} textAnchor={anchor} dominantBaseline="middle" className="fill-fg" style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 17 }}>
            {cat.name}
            <tspan x={lx} dy={17} className="fill-muted" style={{ fontWeight: 600, fontSize: 15 }}>
              {values[cat.id]} / 8
            </tspan>
          </text>
        )
      })}
    </svg>
  )
}
