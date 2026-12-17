import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Film, Paperclip, X } from 'lucide-react'
import { fmt, useI18n } from '../i18n'
import { useAuth } from '../context/auth'
import { backend } from '../lib/backend'
import { MAX_ATTACHMENTS, MAX_VIDEO_BYTES, MEDIA_IMAGE_TYPES, MEDIA_VIDEO_TYPES, prepareImage } from '../lib/files'
import type { MediaFile, PubComment, Publication } from '../lib/types'
import { useNewIds } from './Motion'

function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!file.type.startsWith('image/')) return
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url ? (
    <img src={url} alt="" className="size-full object-cover" />
  ) : (
    <span className="grid size-full place-items-center bg-ink text-white"><Film size={22} /></span>
  )
}

/** Text box with optional photo/video attachments, used for new comments and replies. */
export function Composer({ placeholder, onSubmit, onCancel, autoFocus = false, header, submitLabel, blocked = false, rows }: {
  placeholder: string
  onSubmit: (body: string, files: File[]) => Promise<void>
  onCancel?: () => void
  autoFocus?: boolean
  /** Extra fields above the text box (e.g. a topic title) */
  header?: ReactNode
  submitLabel?: string
  /** Disable submit while extra fields are invalid */
  blocked?: boolean
  rows?: number
}) {
  const { t } = useI18n()
  const L = t.library
  const input = useRef<HTMLInputElement>(null)
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const add = (incoming: File[]) => {
    setError('')
    const ok: File[] = []
    for (const f of incoming) {
      const isImage = MEDIA_IMAGE_TYPES.includes(f.type)
      const isVideo = MEDIA_VIDEO_TYPES.includes(f.type)
      if (!isImage && !isVideo) { setError(fmt(L.errMediaType, { name: f.name })); continue }
      if (isVideo && f.size > MAX_VIDEO_BYTES) { setError(fmt(L.errVideoSize, { name: f.name })); continue }
      if (files.length + ok.length >= MAX_ATTACHMENTS) { setError(L.errTooMany); break }
      ok.push(f)
    }
    if (ok.length) setFiles([...files, ...ok])
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (blocked || (!header && !body.trim() && !files.length)) return
    setBusy(true)
    setError('')
    try {
      // Photos are downscaled before upload; GIFs and videos go as they are.
      const prepared = await Promise.all(files.map((f) => (f.type.startsWith('image/') && f.type !== 'image/gif' ? prepareImage(f, 1600) : f)))
      await onSubmit(body.trim(), prepared)
      setBody('')
      setFiles([])
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="max-w-2xl">
      {header}
      <textarea
        rows={rows ?? (onCancel ? 2 : 3)}
        maxLength={2000}
        className="field"
        placeholder={placeholder}
        aria-label={placeholder}
        value={body}
        autoFocus={autoFocus}
        onChange={(e) => setBody(e.target.value)}
        onPaste={(e) => {
          const pasted = Array.from(e.clipboardData.files)
          if (pasted.length) { e.preventDefault(); add(pasted) }
        }}
      />
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li key={i} className="relative size-20 overflow-hidden rounded-md border border-line">
              <Preview file={f} />
              <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`${t.evaluate.remove}: ${f.name}`}
                className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-ink/75 text-white hover:bg-signal">
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-2 text-[15px] text-signal" role="alert">{error}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || blocked || (!header && !body.trim() && !files.length)} className="btn-primary py-2">
          {busy ? (files.length ? L.uploading : t.common.loading) : submitLabel ?? (onCancel ? L.reply : L.post)}
        </button>
        <button type="button" onClick={() => input.current?.click()} disabled={busy || files.length >= MAX_ATTACHMENTS} className="btn-ghost py-2" title={L.attachHint}>
          <Paperclip size={17} />{L.attach}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="btn-ghost py-2">{L.cancelReply}</button>}
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept={[...MEDIA_IMAGE_TYPES, ...MEDIA_VIDEO_TYPES].join(',')}
          onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = '' }}
        />
      </div>
    </form>
  )
}

export function Media({ items, urls }: { items: MediaFile[]; urls: Record<string, string> }) {
  if (!items?.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {items.map((m) =>
        m.kind === 'video' ? (
          <video key={m.path} src={urls[m.path] || undefined} controls preload="metadata" playsInline className="max-h-72 w-full max-w-md rounded-md border border-line bg-ink" />
        ) : (
          <a key={m.path} href={urls[m.path] || undefined} target="_blank" rel="noopener" className="block overflow-hidden rounded-md border border-line bg-surface">
            {urls[m.path] && <img src={urls[m.path]} alt={m.name} loading="lazy" className="h-36 w-auto max-w-[240px] object-cover" />}
          </a>
        ),
      )}
    </div>
  )
}

interface ItemProps {
  c: PubComment
  ownerId: string
  urls: Record<string, string>
  locale: string
  canDelete: boolean
  labels: { reply: string; delete: string }
  onReply: () => void
  onDelete: () => void
  isNew: boolean
}

function CommentItem({ c, ownerId, urls, locale, canDelete, labels, onReply, onDelete, isNew }: ItemProps) {
  return (
    <div className={`border-l-[3px] pl-3 ${c.author_id === ownerId ? 'border-royal dark:border-l3' : 'border-line'} ${isNew ? 'appear' : ''}`}>
      <div className="flex flex-wrap items-baseline gap-x-2 text-[14px]">
        <span className="font-semibold">{c.author_team || c.author_name}</span>
        {c.author_team && c.author_name && <span className="text-muted">{c.author_name}</span>}
        <span className="num text-muted">{new Date(c.created_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}</span>
      </div>
      {c.body && <p className="mt-0.5 max-w-[72ch] whitespace-pre-line">{c.body}</p>}
      <Media items={c.attachments} urls={urls} />
      <div className="mt-1 flex gap-4 text-[13px]">
        <button onClick={onReply} className="font-semibold text-muted hover:text-fg">{labels.reply}</button>
        {canDelete && <button onClick={onDelete} className="text-muted hover:text-signal">{labels.delete}</button>}
      </div>
    </div>
  )
}

/** Discussion under a shared project. The database only lets the owner, admins and accepted teams read or write. */
export function Comments({ pub }: { pub: Publication }) {
  const { t, lang } = useI18n()
  const L = t.library
  const { profile } = useAuth()
  const [items, setItems] = useState<PubComment[] | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [error, setError] = useState('')

  const { isNew, track } = useNewIds()

  const load = useCallback(async () => {
    try {
      const list = await backend.listComments(pub.id)
      setItems(list)
      track(list.map((c) => c.id))
      const paths = list.flatMap((c) => (c.attachments ?? []).map((a) => a.path))
      setUrls(await backend.mediaUrls(paths))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }, [pub.id])
  useEffect(() => { load() }, [load])

  const { roots, replies } = useMemo(() => {
    const replies = new Map<string, PubComment[]>()
    const roots: PubComment[] = []
    for (const c of items ?? []) {
      if (c.parent_id) replies.set(c.parent_id, [...(replies.get(c.parent_id) ?? []), c])
      else roots.push(c)
    }
    return { roots, replies }
  }, [items])

  const locale = lang === 'kk' ? 'kk-KZ' : lang === 'ru' ? 'ru-RU' : 'en-GB'
  const canDelete = (c: PubComment) => c.author_id === profile?.id || pub.owner_id === profile?.id || profile?.is_admin

  const remove = async (c: PubComment) => {
    try {
      await backend.deleteComment(c)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    load()
  }

  const itemProps = (c: PubComment, rootId: string): ItemProps => ({
    c,
    ownerId: pub.owner_id,
    urls,
    locale,
    canDelete: !!canDelete(c),
    labels: { reply: L.reply, delete: L.delete },
    onReply: () => setReplyTo(replyTo === rootId ? null : rootId),
    onDelete: () => remove(c),
    isNew: isNew(c.id),
  })

  return (
    <section className="no-print mt-12">
      <h2 className="display text-[30px]">{L.comments}</h2>
      <p className="hint mt-1">{L.commentsNote}</p>
      {error && <p className="mt-3 text-[15px] text-signal" role="alert">{error}</p>}

      <ul className="mt-5 space-y-6">
        {items?.length === 0 && <li className="text-muted">{L.noComments}</li>}
        {roots.map((c) => (
          <li key={c.id}>
            <CommentItem {...itemProps(c, c.id)} />
            {((replies.get(c.id)?.length ?? 0) > 0 || replyTo === c.id) && (
              <div className="ml-4 mt-3 space-y-3 sm:ml-8">
                {replies.get(c.id)?.map((r) => <CommentItem key={r.id} {...itemProps(r, c.id)} />)}
                {replyTo === c.id && (
                  <Composer
                    autoFocus
                    placeholder={L.replyPh}
                    onCancel={() => setReplyTo(null)}
                    onSubmit={async (body, files) => {
                      await backend.addComment(pub.id, body, { parentId: c.id, files })
                      setReplyTo(null)
                      await load()
                    }}
                  />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-6">
        <Composer
          placeholder={L.commentPh}
          onSubmit={async (body, files) => {
            await backend.addComment(pub.id, body, { files })
            await load()
          }}
        />
      </div>
    </section>
  )
}
