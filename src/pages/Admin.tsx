import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download } from 'lucide-react'
import { fmt, useI18n } from '../i18n'
import { useAuth } from '../context/auth'
import { backend, type AdminProfileRow } from '../lib/backend'
import type { EvaluationListItem, ThemeMatch } from '../lib/types'
import { Page, Spinner } from '../components/Layout'
import { ThemeBadge } from '../components/Badges'

function downloadCsv(name: string, rows: (string | number | boolean | null)[][]) {
  const esc = (v: string | number | boolean | null) => {
    const s = v == null ? '' : String(v)
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  // BOM so Excel opens Cyrillic and Kazakh text correctly
  const blob = new Blob(['\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

export function AdminPage() {
  const { t, lang } = useI18n()
  const { profile } = useAuth()
  const [profiles, setProfiles] = useState<AdminProfileRow[] | null>(null)
  const [evals, setEvals] = useState<EvaluationListItem[] | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'users' | 'evals'>('evals')
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')
  const [theme, setTheme] = useState<'' | ThemeMatch>('')
  const [minScore, setMinScore] = useState('')

  useEffect(() => {
    if (!profile?.is_admin) return
    Promise.all([backend.adminProfiles(), backend.adminEvaluations()])
      .then(([p, e]) => { setProfiles(p); setEvals(e) })
      .catch((e) => setError(String(e.message ?? e)))
  }, [profile?.is_admin])

  const byUser = useMemo(() => new Map((profiles ?? []).map((p) => [p.id, p])), [profiles])
  const cities = useMemo(
    () => [...new Set((profiles ?? []).map((p) => p.city_region?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [profiles],
  )
  const teamsCount = useMemo(() => new Set((profiles ?? []).map((p) => norm(p.team_name)).filter(Boolean)).size, [profiles])

  const filteredUsers = useMemo(
    () => (profiles ?? []).filter((p) =>
      (!q || norm(p.team_name).includes(norm(q)) || norm(p.full_name).includes(norm(q)) || norm(p.email).includes(norm(q))) &&
      (!city || p.city_region?.trim() === city)),
    [profiles, q, city],
  )
  const filteredEvals = useMemo(
    () => (evals ?? []).filter((e) => {
      const p = byUser.get(e.user_id)
      return (!q || norm(e.team_name).includes(norm(q)) || norm(e.project_title).includes(norm(q))) &&
        (!city || p?.city_region?.trim() === city) &&
        (!theme || e.theme_match === theme) &&
        (!minScore || e.total_score >= Number(minScore))
    }),
    [evals, byUser, q, city, theme, minScore],
  )

  if (!profile?.is_admin) return <Page><p className="py-16 text-lg text-muted">{t.admin.noAccess}</p></Page>
  if (error) return <Page><p className="py-16 text-signal">{error}</p></Page>
  if (!profiles || !evals) return <Page><Spinner label={t.common.loading} /></Page>

  const locale = lang === 'kk' ? 'kk-KZ' : lang === 'ru' ? 'ru-RU' : 'en-GB'
  const d = (iso: string) => new Date(iso).toLocaleDateString(locale)
  const c = t.admin.cols

  const exportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10)
    if (tab === 'users') {
      downloadCsv(`zhezguys-users-${stamp}.csv`, [
        ['name', 'team', 'team_number', 'city', 'role', 'email', 'registered', 'evaluations', 'is_admin'],
        ...filteredUsers.map((p) => [p.full_name, p.team_name, p.team_number, p.city_region, p.role, p.email, p.created_at, p.evaluations_count, p.is_admin]),
      ])
    } else {
      downloadCsv(`zhezguys-evaluations-${stamp}.csv`, [
        ['id', 'date', 'team', 'team_number', 'city', 'project', 'stage', 'theme_match', 'local_impact', 'total_40', 'core_values_20', 'effectiveness_10', 'scalability_10'],
        ...filteredEvals.map((e) => [e.id, e.created_at, e.team_name, e.team_number, byUser.get(e.user_id)?.city_region ?? '', e.project_title, e.project_stage, e.theme_match, e.is_local_impact, e.total_score, e.core_values_score, e.effectiveness_score, e.scalability_score]),
      ])
    }
  }

  const th = 'whitespace-nowrap px-3 py-2.5 text-left text-[13px] font-semibold text-muted'
  const td = 'px-3 py-2.5 align-top'

  return (
    <Page>
      <h1 className="display text-[44px] sm:text-[52px]">{t.admin.title}</h1>

      <dl className="mt-6 grid grid-cols-3 divide-x divide-line border-y border-line">
        {[[t.admin.users, profiles.length], [t.admin.teams, teamsCount], [t.admin.evaluations, evals.length]].map(([label, n]) => (
          <div key={label} className="px-3 py-4 first:pl-0 sm:px-6">
            <dt className="text-[14px] text-muted">{label}</dt>
            <dd className="display num mt-1 text-[44px] leading-none sm:text-[56px]">{n}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line" role="tablist">
        {(['evals', 'users'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-px border-b-[3px] pb-2.5 text-[17px] font-semibold ${tab === k ? 'border-royal dark:border-l3' : 'border-transparent text-muted hover:text-fg'}`}>
            {k === 'evals' ? t.admin.tabEvals : t.admin.tabUsers}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <input className="field max-w-xs" placeholder={t.admin.search} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field w-auto" value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">{t.admin.allCities}</option>
          {cities.map((ct) => <option key={ct}>{ct}</option>)}
        </select>
        {tab === 'evals' && (
          <>
            <select className="field w-auto" value={theme} onChange={(e) => setTheme(e.target.value as ThemeMatch | '')}>
              <option value="">{t.admin.allThemes}</option>
              {(['aligned', 'partial', 'off_topic'] as const).map((m) => <option key={m} value={m}>{t.result.theme[m]}</option>)}
            </select>
            <input className="field num w-32" type="number" min={10} max={40} placeholder={t.admin.minScore} value={minScore} onChange={(e) => setMinScore(e.target.value)} />
          </>
        )}
        <button onClick={exportCsv} className="btn-ghost ml-auto"><Download size={17} />{t.admin.export}</button>
      </div>
      <p className="hint mt-3">{fmt(t.admin.shown, { n: tab === 'evals' ? filteredEvals.length : filteredUsers.length })}</p>

      <div className="mt-2 overflow-x-auto rounded-lg border border-line">
        {tab === 'users' ? (
          <table className="w-full min-w-[900px] text-[15px]">
            <thead className="bg-surface"><tr>
              {[c.name, c.team, c.number, c.city, c.role, c.email, c.registered, c.evals].map((h) => <th key={h} className={th}>{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-line">
              {filteredUsers.map((p) => (
                <tr key={p.id}>
                  <td className={td}>{p.full_name}{p.is_admin && <span className="ml-1.5 rounded bg-royal px-1 text-[11px] font-bold text-white">admin</span>}</td>
                  <td className={`${td} font-semibold`}>{p.team_name}</td>
                  <td className={`${td} num`}>{p.team_number}</td>
                  <td className={td}>{p.city_region}</td>
                  <td className={td}>{t.auth.roles[p.role] ?? p.role}</td>
                  <td className={`${td} text-muted`}>{p.email}</td>
                  <td className={`${td} num whitespace-nowrap`}>{d(p.created_at)}</td>
                  <td className={`${td} num text-right`}>{p.evaluations_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full min-w-[960px] text-[15px]">
            <thead className="bg-surface"><tr>
              {[c.date, c.team, c.city, c.project, c.theme, c.score, 'Core Values', t.result.effectiveness, t.result.scalability, ''].map((h, i) => <th key={i} className={th}>{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-line">
              {filteredEvals.map((e) => (
                <tr key={e.id}>
                  <td className={`${td} num whitespace-nowrap`}>{d(e.created_at)}</td>
                  <td className={`${td} font-semibold`}>{e.team_name}{e.team_number && <span className="num ml-1 font-normal text-muted">#{e.team_number}</span>}</td>
                  <td className={td}>{byUser.get(e.user_id)?.city_region}</td>
                  <td className={`${td} max-w-64`}>{e.project_title}{e.is_local_impact && <span className="ml-1.5 text-[12px] font-semibold text-emerald-700 dark:text-emerald-300">local</span>}</td>
                  <td className={td}><ThemeBadge match={e.theme_match} /></td>
                  <td className={`${td} display num text-[22px]`}>{e.total_score}</td>
                  <td className={`${td} num`}>{e.core_values_score}</td>
                  <td className={`${td} num`}>{e.effectiveness_score}</td>
                  <td className={`${td} num`}>{e.scalability_score}</td>
                  <td className={td}><Link to={`/result/${e.id}`} className="font-semibold text-royal hover:underline dark:text-l3">{t.my.open}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
