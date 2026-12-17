import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { backend } from '../lib/backend'
import type { EvaluationListItem } from '../lib/types'
import { Page, SkeletonList } from '../components/Layout'
import { ThemeBadge } from '../components/Badges'

function Trend({ items }: { items: EvaluationListItem[] }) {
  const pts = [...items].reverse()
  const W = 600, H = 120, P = 14
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, pts.length - 1)
  const y = (v: number) => H - P - ((v - 10) / 30) * (H - 2 * P) // axis 10–40
  const d = pts.map((e, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(e.total_score).toFixed(1)}`).join('')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={pts.map((e) => e.total_score).join(', ')}>
      {[20, 30, 40].map((v) => (
        <g key={v}>
          <line x1={P} x2={W - P} y1={y(v)} y2={y(v)} className="stroke-line" strokeDasharray={v === 30 ? '4 4' : undefined} />
          <text x={W - P} y={y(v) - 4} textAnchor="end" className="fill-muted" fontSize="11">{v}</text>
        </g>
      ))}
      <path d={d} fill="none" stroke="#0047AB" strokeWidth="2.5" strokeLinejoin="round" className="dark:[stroke:#60A5FA]" />
      {pts.map((e, i) => <circle key={e.id} cx={x(i)} cy={y(e.total_score)} r="4" fill="#0047AB" className="dark:[fill:#60A5FA]" />)}
    </svg>
  )
}

export function MyEvaluationsPage() {
  const { t, lang } = useI18n()
  const [items, setItems] = useState<EvaluationListItem[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    backend.listMyEvaluations().then(setItems).catch((e) => setError(String(e.message ?? e)))
  }, [])
  const locale = lang === 'kk' ? 'kk-KZ' : lang === 'ru' ? 'ru-RU' : 'en-GB'

  return (
    <Page className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-[44px] sm:text-[52px]">{t.my.title}</h1>
        <Link to="/evaluate" className="btn-primary">{t.result.newEval}</Link>
      </div>
      {error && <p className="mt-6 text-signal">{error}</p>}
      {!items && !error && <SkeletonList label={t.common.loading} />}
      {items && items.length === 0 && <p className="mt-10 max-w-[50ch] text-lg text-muted">{t.my.empty}</p>}
      {items && items.length > 1 && (
        <figure className="mt-8">
          <figcaption className="mb-2 text-[15px] font-semibold">{t.my.trend}</figcaption>
          <Trend items={items} />
        </figure>
      )}
      {items && items.length > 0 && (
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {items.map((e) => (
            <li key={e.id}>
              <Link to={`/result/${e.id}`} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 py-4 hover:bg-surface sm:grid-cols-[1fr_auto_auto] sm:px-2">
                <div className="min-w-0">
                  <div className="truncate text-[17px] font-semibold">{e.project_title}</div>
                  <div className="text-sm text-muted">{new Date(e.created_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</div>
                </div>
                <div className="hidden sm:block"><ThemeBadge match={e.theme_match} /></div>
                <div className="display num text-right text-[34px] leading-none">
                  {e.total_score}<span className="text-[18px] text-muted"> / 40</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
