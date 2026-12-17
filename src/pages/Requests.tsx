import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fmt, useI18n } from '../i18n'
import { backend } from '../lib/backend'
import type { AccessRequest, RequestStatus } from '../lib/types'
import { Page, SkeletonList } from '../components/Layout'
import { REQUESTS_CHANGED } from '../lib/events'

const statusCls: Record<RequestStatus, string> = {
  pending: 'border-amber-400/70 bg-amber-100/70 text-amber-900 dark:bg-amber-400/10 dark:text-amber-200',
  approved: 'border-glow/60 bg-glow/12 text-emerald-800 dark:text-emerald-300',
  declined: 'border-line text-muted',
}



export function RequestsPage() {
  const { t, lang } = useI18n()
  const L = t.library
  const [tab, setTab] = useState<'in' | 'out'>('in')
  const [incoming, setIncoming] = useState<AccessRequest[] | null>(null)
  const [outgoing, setOutgoing] = useState<AccessRequest[] | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    Promise.all([backend.incomingRequests(), backend.myRequests()])
      .then(([i, o]) => { setIncoming(i); setOutgoing(o) })
      .catch((e) => setError(String(e.message ?? e)))
  }, [])
  useEffect(load, [load])

  const decide = async (id: string, status: RequestStatus) => {
    setError('')
    try {
      await backend.decideRequest(id, status)
      load()
      window.dispatchEvent(new Event(REQUESTS_CHANGED))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const locale = lang === 'kk' ? 'kk-KZ' : lang === 'ru' ? 'ru-RU' : 'en-GB'
  const date = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const pendingIn = incoming?.filter((r) => r.status === 'pending').length ?? 0
  const list = tab === 'in' ? incoming : outgoing

  const Status = ({ s }: { s: RequestStatus }) => (
    <span className={`inline-flex whitespace-nowrap rounded-md border px-2.5 py-1 text-[14px] font-semibold ${statusCls[s]}`}>{L.status[s]}</span>
  )

  return (
    <Page className="max-w-4xl">
      <h1 className="display text-[44px] sm:text-[52px]">{L.requestsTitle}</h1>

      <div className="mt-6 flex gap-6 border-b border-line" role="tablist">
        {(['in', 'out'] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-px flex items-center gap-2 border-b-[3px] pb-2.5 text-[17px] font-semibold ${tab === k ? 'border-royal dark:border-l3' : 'border-transparent text-muted hover:text-fg'}`}>
            {k === 'in' ? L.incoming : L.outgoing}
            {k === 'in' && pendingIn > 0 && <span className="num rounded-full bg-signal px-2 text-[13px] text-white">{pendingIn}</span>}
          </button>
        ))}
      </div>

      {error && <p className="mt-4 text-signal" role="alert">{error}</p>}
      {!list && !error && <SkeletonList label={t.common.loading} />}
      {list && list.length === 0 && (
        <p className="mt-8 max-w-[50ch] text-lg text-muted">
          {tab === 'in' ? L.noIncoming : <>{L.noOutgoing} <Link to="/library" className="font-semibold text-royal underline dark:text-l3">{L.nav}</Link></>}
        </p>
      )}

      {list && list.length > 0 && (
        <ul className="mt-2 divide-y divide-line">
          {list.map((r) => (
            <li key={r.id} className="py-5">
              <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <div className="min-w-0 flex-1">
                  {tab === 'in' ? (
                    <>
                      <p className="text-[17px]">
                        <span className="font-bold">{r.requester_team || r.requester_name}</span>
                        <span className="text-muted">{r.requester_city && `, ${r.requester_city}`}{r.requester_team && r.requester_name && ` (${r.requester_name})`}</span>
                      </p>
                      <p className="text-[15px] text-muted">{fmt(L.forProject, { title: r.publication?.project_title ?? '' })}</p>
                    </>
                  ) : (
                    <p className="text-[17px]">{fmt(L.toTeam, { team: r.publication?.team_name ?? '', title: r.publication?.project_title ?? '' })}</p>
                  )}
                  {r.message && <p className="mt-2 max-w-[64ch] border-l-[3px] border-line pl-3 italic">{r.message}</p>}
                  <p className="num mt-2 text-[13px] text-muted">{date(r.created_at)}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {tab === 'in' && r.status === 'pending' && (
                    <>
                      <button onClick={() => decide(r.id, 'approved')} className="btn-primary py-2">{L.accept}</button>
                      <button onClick={() => decide(r.id, 'declined')} className="btn-ghost py-2">{L.decline}</button>
                    </>
                  )}
                  {tab === 'in' && r.status === 'approved' && (
                    <>
                      <Status s="approved" />
                      <button onClick={() => decide(r.id, 'declined')} className="btn-ghost py-2 text-signal">{L.revoke}</button>
                    </>
                  )}
                  {tab === 'in' && r.status === 'declined' && (
                    <>
                      <Status s="declined" />
                      <button onClick={() => decide(r.id, 'approved')} className="btn-ghost py-2">{L.accept}</button>
                    </>
                  )}
                  {tab === 'out' && (
                    <>
                      <Status s={r.status} />
                      {r.status === 'approved' && r.publication && (
                        <Link to={`/result/${r.publication.evaluation_id}`} className="btn-primary py-2">{L.open}</Link>
                      )}
                    </>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
