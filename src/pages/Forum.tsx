import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2, Lock, Pin, Plus, Trash2 } from 'lucide-react'
import { useI18n } from '../i18n'
import { backend } from '../lib/backend'
import { useAuth } from '../context/auth'
import type { ForumCategory, ForumTopic, Lang } from '../lib/types'
import { Page, SkeletonList } from '../components/Layout'
import { Composer } from '../components/Comments'
import { Avatar } from '../components/Avatar'

export const CATEGORY_COLOR: Record<ForumCategory, string> = {
  innovation: 'text-rubric dark:text-l3',
  robot: 'text-royal dark:text-l2',
  core_values: 'text-emerald-700 dark:text-emerald-300',
  other: 'text-muted',
}

/** Avatar paths of the given authors; a failed lookup just leaves the initials. */
export function useAuthorAvatars(ids: string[]) {
  const key = [...new Set(ids)].sort().join(',')
  const [map, setMap] = useState<Record<string, string>>({})
  useEffect(() => {
    if (!key) return
    let alive = true
    backend.authorAvatars(key.split(',')).then((m) => alive && setMap(m)).catch(() => {})
    return () => { alive = false }
  }, [key])
  return map
}

/** "5 hours ago" in the interface language */
export function timeAgo(iso: string, lang: Lang) {
  const rtf = new Intl.RelativeTimeFormat(lang === 'kk' ? 'kk' : lang, { numeric: 'auto' })
  const s = (new Date(iso).getTime() - Date.now()) / 1000
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [['second', 60], ['minute', 60], ['hour', 24], ['day', 30], ['month', 12], ['year', Infinity]]
  let v = s
  for (const [unit, size] of steps) {
    if (Math.abs(v) < size) return rtf.format(Math.round(v), unit)
    v /= size
  }
  return ''
}

const CATS: ForumCategory[] = ['innovation', 'robot', 'core_values', 'other']

function NewTopic({ onCreated, onCancel }: { onCreated: (t: ForumTopic) => void; onCancel: () => void }) {
  const { t } = useI18n()
  const F = t.forum
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<ForumCategory>('innovation')
  const len = title.trim().length
  return (
    <div className="mt-6 border-y border-line py-6">
      <Composer
        rows={5}
        placeholder={F.bodyPh}
        submitLabel={F.create}
        blocked={len < 5 || len > 140}
        onCancel={onCancel}
        onSubmit={async (body, files) => {
          onCreated(await backend.createTopic({ category, title: title.trim(), body }, files))
        }}
        header={
          <div className="mb-3 space-y-4">
            <fieldset>
              <legend className="label">{F.category}</legend>
              <div className="flex flex-wrap gap-2">
                {CATS.map((c) => (
                  <label key={c} className={`cursor-pointer rounded-md border px-3 py-1.5 text-[15px] font-medium ${category === c ? 'border-royal bg-royal text-white dark:border-l3 dark:bg-l3 dark:text-ink' : 'border-line hover:bg-surface'}`}>
                    <input type="radio" name="cat" className="sr-only" checked={category === c} onChange={() => setCategory(c)} />
                    {F.categories[c]}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="topic-title" className="label">{F.titleLabel}</label>
              <input id="topic-title" className="field text-[17px]" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={F.titlePh} autoFocus />
              <p className={`hint mt-1 ${len > 0 && len < 5 ? 'text-signal' : ''}`}>{F.titleHint}</p>
            </div>
          </div>
        }
      />
    </div>
  )
}

export function ForumPage() {
  const { t, lang } = useI18n()
  const F = t.forum
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [topics, setTopics] = useState<ForumTopic[] | null>(null)
  const [error, setError] = useState('')
  const [cat, setCat] = useState<'all' | ForumCategory>('all')
  const [q, setQ] = useState('')
  const [composing, setComposing] = useState(false)

  const load = useCallback(() => {
    backend.listTopics().then(setTopics).catch((e) => setError(String(e.message ?? e)))
  }, [])
  useEffect(load, [load])

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (topics ?? []).filter((x) =>
      (cat === 'all' || x.category === cat) &&
      (!needle || [x.title, x.body, x.author_team].some((v) => v.toLowerCase().includes(needle))))
  }, [topics, cat, q])
  const avatars = useAuthorAvatars((topics ?? []).map((x) => x.author_id))

  return (
    <Page className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-[44px] sm:text-[56px]">{F.title}</h1>
        {!composing && (
          <button onClick={() => setComposing(true)} className="btn-primary"><Plus size={18} />{F.newTopic}</button>
        )}
      </div>
      <p className="mt-2 max-w-[68ch] text-muted">{F.intro}</p>

      {composing && <NewTopic onCancel={() => setComposing(false)} onCreated={(tp) => navigate(`/forum/${tp.id}`)} />}

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {(['all', ...CATS] as const).map((c) => (
            <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
              className={`rounded-md px-3 py-1.5 text-[15px] font-medium ${cat === c ? 'bg-ink text-white dark:bg-white dark:text-ink' : 'text-muted hover:bg-surface hover:text-fg'}`}>
              {F.categories[c]}
            </button>
          ))}
        </div>
        <input className="field w-full sm:ml-auto sm:w-auto sm:max-w-xs" placeholder={F.search} value={q} onChange={(e) => setQ(e.target.value)} aria-label={F.search} />
      </div>

      {error && <p className="mt-4 text-signal" role="alert">{error}</p>}
      {!topics && !error && <SkeletonList label={t.common.loading} />}
      {topics && shown.length === 0 && <p className="mt-10 text-lg text-muted">{topics.length ? F.noMatch : F.empty}</p>}

      {shown.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {shown.map((x) => (
            <li key={x.id} className={`flex items-center gap-2 ${x.is_hidden ? 'opacity-60' : ''}`}>
              <Link to={`/forum/${x.id}`} className="grid min-w-0 flex-1 grid-cols-[auto_1fr_auto] items-start gap-x-4 py-5 hover:bg-surface sm:gap-x-5 sm:px-2">
                <Avatar path={avatars[x.author_id]} name={x.author_team || x.author_name} size={44} className="mt-0.5" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold">
                    <span className={CATEGORY_COLOR[x.category]}>{F.categories[x.category]}</span>
                    {x.is_pinned && <span className="flex items-center gap-1 text-signal"><Pin size={13} />{F.pinned}</span>}
                    {x.is_locked && <span className="flex items-center gap-1 text-muted"><Lock size={13} />{F.closed}</span>}
                    {x.is_hidden && <span className="text-signal">{F.hidden}</span>}
                  </div>
                  <h2 className="mt-1 text-[19px] font-bold leading-snug">{x.title}</h2>
                  <p className="mt-1 text-[14px] text-muted">
                    <span className="font-medium text-fg">{x.author_team || x.author_name}</span>
                    {x.author_city && <span>, {x.author_city}</span>}
                    <span className="ml-3">{timeAgo(x.last_activity_at, lang)}</span>
                  </p>
                </div>
                <div className="flex flex-col items-end justify-center gap-1 text-right">
                  <span className="display num text-[30px] leading-none">{x.reply_count}</span>
                  <span className="text-[13px] text-muted">{F.answersWord}</span>
                  {x.accepted_reply_id && <span className="flex items-center gap-1 text-[13px] font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={14} />{F.solved}</span>}
                </div>
              </Link>
              {(profile?.is_admin || x.author_id === profile?.id) && (
                <button
                  onClick={async () => {
                    if (!confirm(F.deleteConfirm)) return
                    try { await backend.deleteTopic(x); load() } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
                  }}
                  className="grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-signal/10 hover:text-signal"
                  aria-label={`${F.deleteTopic}: ${x.title}`}
                  title={F.deleteTopic}
                >
                  <Trash2 size={18} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
