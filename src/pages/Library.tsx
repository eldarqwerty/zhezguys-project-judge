import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useAuth } from '../context/auth'
import { backend } from '../lib/backend'
import type { AccessRequest, Publication } from '../lib/types'
import { Page, Spinner } from '../components/Layout'
import { LocalBadge, ThemeBadge } from '../components/Badges'

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

function RequestForm({ onSend, onCancel }: { onSend: (msg: string) => Promise<void>; onCancel: () => void }) {
  const { t } = useI18n()
  const L = t.library
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="mt-3 space-y-2"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        await onSend(msg.trim()).finally(() => setBusy(false))
      }}
    >
      <label className="sr-only" htmlFor="req-msg">{L.messageLabel}</label>
      <textarea id="req-msg" rows={2} maxLength={500} className="field text-[15px]" placeholder={L.messagePh} value={msg} onChange={(e) => setMsg(e.target.value)} autoFocus />
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn-primary py-2">{L.send}</button>
        <button type="button" onClick={onCancel} className="btn-ghost py-2">{t.common.back}</button>
      </div>
    </form>
  )
}

export function LibraryPage() {
  const { t } = useI18n()
  const L = t.library
  const { profile } = useAuth()
  const [pubs, setPubs] = useState<Publication[] | null>(null)
  const [reqs, setReqs] = useState<AccessRequest[]>([])
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')
  const [asking, setAsking] = useState<string | null>(null)

  const load = useCallback(() => {
    Promise.all([backend.listLibrary(), backend.myRequests()])
      .then(([p, r]) => { setPubs(p); setReqs(r) })
      .catch((e) => setError(String(e.message ?? e)))
  }, [])
  useEffect(load, [load])

  const byPub = useMemo(() => new Map(reqs.map((r) => [r.publication_id, r])), [reqs])
  const cities = useMemo(() => [...new Set((pubs ?? []).map((p) => p.city_region.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [pubs])
  const shown = useMemo(
    () => (pubs ?? []).filter((p) =>
      (!q || [p.team_name, p.project_title, p.city_region, p.pitch].some((v) => norm(v).includes(norm(q)))) &&
      (!city || p.city_region.trim() === city)),
    [pubs, q, city],
  )

  const act = async (fn: () => Promise<void>) => {
    setError('')
    try {
      await fn()
      setAsking(null)
      load()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const action = (p: Publication) => {
    if (p.owner_id === profile?.id) {
      return <Link to={`/result/${p.evaluation_id}`} className="font-semibold text-royal hover:underline dark:text-l3">{L.yours}</Link>
    }
    const r = byPub.get(p.id)
    if (r?.status === 'approved') return <Link to={`/result/${p.evaluation_id}`} className="btn-primary py-2">{L.open}</Link>
    if (r?.status === 'pending') {
      return (
        <div className="text-[15px]">
          <p className="text-muted">{L.requestSent}</p>
          <button onClick={() => act(() => backend.cancelRequest(r.id))} className="mt-1 text-[14px] font-semibold text-muted underline hover:text-signal">{L.cancel}</button>
        </div>
      )
    }
    if (asking === p.id) return null // the form opens under the description
    return (
      <div className="text-[15px]">
        {r?.status === 'declined' && <p className="mb-1 text-muted">{L.declined}</p>}
        <button onClick={() => setAsking(p.id)} className="btn-ghost py-2">{r?.status === 'declined' ? L.askAgain : L.request}</button>
      </div>
    )
  }

  return (
    <Page>
      <h1 className="display text-[44px] sm:text-[56px]">{L.title}</h1>
      <p className="mt-2 max-w-[68ch] text-muted">{L.intro}</p>

      <div className="mt-8 flex flex-wrap gap-2">
        <input className="field max-w-sm" placeholder={L.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={L.search} />
        <select className="field w-auto" value={city} onChange={(e) => setCity(e.target.value)} aria-label={L.allCities}>
          <option value="">{L.allCities}</option>
          {cities.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {error && <p className="mt-4 text-signal" role="alert">{error}</p>}
      {!pubs && !error && <Spinner label={t.common.loading} />}
      {pubs && pubs.length === 0 && <p className="mt-10 max-w-[50ch] text-lg text-muted">{L.empty}</p>}

      {shown.length > 0 && (
        <ul className="mt-6 divide-y divide-line border-y border-line">
          {shown.map((p) => (
            <li key={p.id} className={`grid gap-x-8 gap-y-3 py-6 md:grid-cols-[180px_1fr_200px] ${p.is_hidden ? 'opacity-60' : ''}`}>
              <div>
                <div className="font-semibold">{p.team_name}{p.team_number && <span className="num font-normal text-muted"> #{p.team_number}</span>}</div>
                <div className="text-[15px] text-muted">{p.city_region}</div>
                <div className="mt-1 text-[14px] text-muted">{t.evaluate.stages[p.project_stage].t}</div>
              </div>
              <div className="min-w-0">
                <h2 className="display text-[28px] leading-tight">{p.project_title}</h2>
                <p className="mt-1.5 max-w-[64ch]">{p.pitch}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ThemeBadge match={p.theme_match} />
                  {p.is_local_impact && <LocalBadge />}
                  {p.is_hidden && <span className="rounded-md border border-signal/50 px-2.5 py-1.5 text-[14px] font-semibold text-signal">{L.hidden}</span>}
                </div>
              </div>
              <div className="md:text-right">
                <div className="display num text-[34px] leading-none">
                  {p.total_score !== null ? <>{p.total_score}<span className="text-[18px] text-muted"> / 40</span></> : <span className="text-[16px] font-semibold text-muted">{L.scoreHidden}</span>}
                </div>
                <div className="mt-3">{action(p)}</div>
                {profile?.is_admin && p.owner_id !== profile.id && (
                  <button onClick={() => act(() => backend.updatePublication(p.id, { is_hidden: !p.is_hidden }))} className="mt-3 text-[13px] text-muted underline hover:text-signal">
                    {p.is_hidden ? L.unhide : L.hide}
                  </button>
                )}
              </div>
              {asking === p.id && (
                <div className="max-w-xl md:col-span-2 md:col-start-2">
                  <RequestForm
                    onCancel={() => setAsking(null)}
                    onSend={(msg) => act(async () => {
                      const prev = byPub.get(p.id)
                      if (prev) await backend.cancelRequest(prev.id) // a declined request is replaced by a new one
                      await backend.requestAccess(p.id, msg)
                    })}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
