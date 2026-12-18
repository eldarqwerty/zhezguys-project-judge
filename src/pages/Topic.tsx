import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, LockOpen, Pin, PinOff, Trash2 } from 'lucide-react'
import { useI18n } from '../i18n'
import { useAuth } from '../context/auth'
import { backend } from '../lib/backend'
import type { ForumReply, ForumTopic, TopicModeration } from '../lib/types'
import { Page, Spinner } from '../components/Layout'
import { Composer, Media } from '../components/Comments'
import { CATEGORY_COLOR, timeAgo, useAuthorAvatars } from './Forum'
import { Avatar } from '../components/Avatar'
import { useNewIds } from '../components/Motion'

export function TopicPage() {
  const { id } = useParams()
  const { t, lang } = useI18n()
  const F = t.forum
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [topic, setTopic] = useState<ForumTopic | null | undefined>(undefined)
  const [replies, setReplies] = useState<ForumReply[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  const { isNew, track } = useNewIds()
  const avatars = useAuthorAvatars([...(topic ? [topic.author_id] : []), ...replies.map((r) => r.author_id)])

  const load = useCallback(async () => {
    if (!id) return
    try {
      const [tp, rs] = await Promise.all([backend.getTopic(id), backend.listReplies(id)])
      setTopic(tp)
      setReplies(rs)
      track(rs.map((r) => r.id))
      const paths = [...(tp?.attachments ?? []), ...rs.flatMap((r) => r.attachments)].map((a) => a.path)
      setUrls(await backend.mediaUrls(paths, 'forum-media'))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setTopic((prev) => prev ?? null)
    }
  }, [id])
  useEffect(() => { load() }, [load])

  const act = async (fn: () => Promise<void>) => {
    setError('')
    try {
      await fn()
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  if (topic === undefined) return <Page><Spinner label={t.common.loading} /></Page>
  if (!topic) return <Page><p className="py-16 text-muted">{error || F.notFound}</p></Page>

  const isAdmin = !!profile?.is_admin
  const isAuthor = topic.author_id === profile?.id
  const moderate = (patch: TopicModeration) => act(() => backend.moderateTopic(topic.id, patch))
  const sorted = [...replies].sort((a, b) =>
    Number(b.id === topic.accepted_reply_id) - Number(a.id === topic.accepted_reply_id) || a.created_at.localeCompare(b.created_at))

  const Meta = ({ team, name, city, at }: { team: string; name: string; city: string; at: string }) => (
    <p className="text-[14px] text-muted">
      <span className="font-semibold text-fg">{team || name}</span>
      {team && name && <span> ({name})</span>}
      {city && <span>, {city}</span>}
      <span className="ml-3" title={new Date(at).toLocaleString()}>{timeAgo(at, lang)}</span>
    </p>
  )

  return (
    <Page className="max-w-3xl">
      <Link to="/forum" className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-muted hover:text-fg"><ArrowLeft size={16} />{F.back}</Link>

      <article className="mt-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-semibold">
          <span className={CATEGORY_COLOR[topic.category]}>{F.categories[topic.category]}</span>
          {topic.is_pinned && <span className="flex items-center gap-1 text-signal"><Pin size={13} />{F.pinned}</span>}
          {topic.is_locked && <span className="flex items-center gap-1 text-muted"><Lock size={13} />{F.closed}</span>}
          {topic.is_hidden && <span className="text-signal">{F.hidden}</span>}
        </div>
        <h1 className="display mt-2 text-[34px] leading-tight sm:text-[42px]">{topic.title}</h1>
        <div className="mt-3 flex items-center gap-3">
          <Avatar path={avatars[topic.author_id]} name={topic.author_team || topic.author_name} size={40} />
          <Meta team={topic.author_team} name={topic.author_name} city={topic.author_city} at={topic.created_at} />
        </div>
        {topic.body && <p className="mt-4 max-w-[70ch] whitespace-pre-line text-[17px] leading-relaxed">{topic.body}</p>}
        <Media items={topic.attachments} urls={urls} />

        {(isAdmin || isAuthor) && (
          <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
            {isAdmin && (
              <>
                <button onClick={() => moderate({ is_pinned: !topic.is_pinned })} className="btn-ghost py-1.5 text-[14px]">
                  {topic.is_pinned ? <PinOff size={16} /> : <Pin size={16} />}{topic.is_pinned ? F.unpin : F.pin}
                </button>
                <button onClick={() => moderate({ is_locked: !topic.is_locked })} className="btn-ghost py-1.5 text-[14px]">
                  {topic.is_locked ? <LockOpen size={16} /> : <Lock size={16} />}{topic.is_locked ? F.unlock : F.lock}
                </button>
                <button onClick={() => moderate({ is_hidden: !topic.is_hidden })} className="btn-ghost py-1.5 text-[14px]">
                  {topic.is_hidden ? <Eye size={16} /> : <EyeOff size={16} />}{topic.is_hidden ? F.unhide : F.hide}
                </button>
              </>
            )}
            <button
              onClick={() => { if (confirm(F.deleteConfirm)) act(async () => { await backend.deleteTopic(topic); navigate('/forum') }) }}
              className="btn-ghost border-signal/40 py-1.5 text-[14px] text-signal hover:bg-signal/10"
            >
              <Trash2 size={16} />{F.deleteTopic}
            </button>
          </div>
        )}
      </article>

      {error && <p className="mt-4 text-signal" role="alert">{error}</p>}

      <section className="mt-10 border-t border-line pt-6">
        <h2 className="display text-[26px]">{F.answersTitle}</h2>
        {sorted.length === 0 && <p className="mt-2 text-muted">{F.noReplies}</p>}
        <ul className="mt-4 space-y-5">
          {sorted.map((r) => {
            const best = r.id === topic.accepted_reply_id
            return (
              <li key={r.id} className={`flex gap-3 ${isNew(r.id) ? 'appear' : ''}`}>
                <Avatar path={avatars[r.author_id]} name={r.author_team || r.author_name} size={40} className="mt-0.5" />
                <div className={`min-w-0 flex-1 border-l-[3px] pl-3 ${best ? 'border-glow' : r.author_id === topic.author_id ? 'border-royal dark:border-l3' : 'border-line'}`}>
                {best && <p className="mb-1 flex items-center gap-1 text-[13px] font-bold text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={14} />{F.best}</p>}
                <Meta team={r.author_team} name={r.author_name} city={r.author_city} at={r.created_at} />
                {r.body && <p className="mt-1 max-w-[70ch] whitespace-pre-line">{r.body}</p>}
                <Media items={r.attachments} urls={urls} />
                <div className="mt-1 flex flex-wrap gap-4 text-[13px]">
                  {(isAuthor || isAdmin) && (
                    <button onClick={() => act(() => backend.setBestAnswer(topic.id, best ? null : r.id))} className="font-semibold text-muted hover:text-fg">
                      {best ? F.unmarkBest : F.markBest}
                    </button>
                  )}
                  {(r.author_id === profile?.id || isAdmin) && (
                    <button onClick={() => act(() => backend.deleteReply(r))} className="text-muted hover:text-signal">{t.library.delete}</button>
                  )}
                </div>
                </div>
              </li>
            )
          })}
        </ul>

        <div className="mt-8">
          {topic.is_locked && !isAdmin ? (
            <p className="flex items-center gap-2 text-muted"><Lock size={16} />{F.closedNote}</p>
          ) : (
            <Composer
              placeholder={F.answerPh}
              submitLabel={F.answer}
              onSubmit={async (body, files) => {
                await backend.addReply(topic.id, body, files)
                await load()
              }}
            />
          )}
        </div>
      </section>
    </Page>
  )
}
