import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useI18n } from '../i18n'
import { useAuth } from '../context/auth'
import { backend } from '../lib/backend'
import type { PubComment, Publication } from '../lib/types'

/** Discussion under a shared project. The database only lets the owner, admins and accepted teams read or write. */
export function Comments({ pub }: { pub: Publication }) {
  const { t, lang } = useI18n()
  const L = t.library
  const { profile } = useAuth()
  const [items, setItems] = useState<PubComment[] | null>(null)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    backend.listComments(pub.id).then(setItems).catch((e) => setError(String(e.message ?? e)))
  }, [pub.id])
  useEffect(load, [load])

  const post = async (e: FormEvent) => {
    e.preventDefault()
    const text = body.trim()
    if (!text) return
    setBusy(true)
    setError('')
    try {
      await backend.addComment(pub.id, text)
      setBody('')
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: string) => {
    await backend.deleteComment(id).catch((e) => setError(String(e.message ?? e)))
    load()
  }

  const locale = lang === 'kk' ? 'kk-KZ' : lang === 'ru' ? 'ru-RU' : 'en-GB'
  const canDelete = (c: PubComment) => c.author_id === profile?.id || pub.owner_id === profile?.id || profile?.is_admin

  return (
    <section className="no-print mt-12">
      <h2 className="display text-[30px]">{L.comments}</h2>
      <p className="hint mt-1">{L.commentsNote}</p>

      <ul className="mt-5 space-y-4">
        {items?.length === 0 && <li className="text-muted">{L.noComments}</li>}
        {items?.map((c) => (
          <li key={c.id} className={`border-l-[3px] pl-3 ${c.author_id === pub.owner_id ? 'border-royal dark:border-l3' : 'border-line'}`}>
            <div className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
              <span className="font-semibold">{c.author_team || c.author_name}</span>
              {c.author_team && c.author_name && <span className="text-muted">{c.author_name}</span>}
              <span className="num text-muted">{new Date(c.created_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
              {canDelete(c) && (
                <button onClick={() => remove(c.id)} className="ml-auto text-[13px] text-muted hover:text-signal">{L.delete}</button>
              )}
            </div>
            <p className="mt-0.5 max-w-[72ch] whitespace-pre-line">{c.body}</p>
          </li>
        ))}
      </ul>

      <form onSubmit={post} className="mt-5 max-w-2xl">
        <textarea rows={3} maxLength={2000} className="field" placeholder={L.commentPh} value={body} onChange={(e) => setBody(e.target.value)} aria-label={L.commentPh} />
        {error && <p className="mt-2 text-[15px] text-signal" role="alert">{error}</p>}
        <button type="submit" disabled={busy || !body.trim()} className="btn-primary mt-2">{L.post}</button>
      </form>
    </section>
  )
}
