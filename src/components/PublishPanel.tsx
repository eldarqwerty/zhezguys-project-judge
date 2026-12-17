import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpenCheck } from 'lucide-react'
import { fmt, useI18n } from '../i18n'
import { backend } from '../lib/backend'
import type { Publication, PublicationSettings } from '../lib/types'
import { REQUESTS_CHANGED } from '../lib/events'

const MAX = 300
const MIN = 10

/** Owner-only panel on the report page: publish the project card to the Library and manage it. */
export function PublishPanel({ evaluationId, pub, onChange }: { evaluationId: string; pub: Publication | null; onChange: (p: Publication | null) => void }) {
  const { t } = useI18n()
  const L = t.library
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<PublicationSettings>({ pitch: '', show_score: false, share_files: false })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (pub) setForm({ pitch: pub.pitch, show_score: pub.show_score, share_files: pub.share_files })
  }, [pub])

  const len = form.pitch.trim().length
  const valid = len >= MIN && len <= MAX
  const dirty = !pub || pub.pitch !== form.pitch.trim() || pub.show_score !== form.show_score || pub.share_files !== form.share_files

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      const settings = { ...form, pitch: form.pitch.trim() }
      if (pub) {
        await backend.updatePublication(pub.id, settings)
        onChange(await backend.publicationForEvaluation(evaluationId))
        setMsg({ ok: true, text: L.saved })
      } else {
        onChange(await backend.publish(evaluationId, settings))
        window.dispatchEvent(new Event(REQUESTS_CHANGED))
      }
    })

  const remove = () => {
    if (!pub || !confirm(L.unpublishConfirm)) return
    run(async () => {
      await backend.unpublish(pub.id)
      onChange(null)
      setOpen(false)
      setForm({ pitch: '', show_score: false, share_files: false })
    })
  }

  if (!pub && !open) {
    return (
      <section className="no-print mt-12 flex flex-col gap-4 border-y border-line py-6 sm:flex-row sm:items-center">
        <BookOpenCheck size={28} className="shrink-0 text-royal dark:text-l3" />
        <div className="flex-1">
          <h2 className="text-[19px] font-bold">{L.publishTitle}</h2>
          <p className="mt-1 max-w-[70ch] text-muted">{L.publishText}</p>
        </div>
        <button onClick={() => setOpen(true)} className="btn-ghost shrink-0">{L.publish}</button>
      </section>
    )
  }

  return (
    <section className="no-print mt-12 border-y border-line py-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <BookOpenCheck size={24} className="text-royal dark:text-l3" />
        <h2 className="text-[19px] font-bold">{pub ? L.published : L.publishTitle}</h2>
        {pub && (
          <span className="flex gap-4 text-[15px] sm:ml-auto">
            <Link to="/library" className="font-semibold text-royal hover:underline dark:text-l3">{L.viewInLibrary}</Link>
            <Link to="/requests" className="font-semibold text-royal hover:underline dark:text-l3">{L.manageRequests}</Link>
          </span>
        )}
      </div>
      {!pub && <p className="mt-2 max-w-[70ch] text-muted">{L.publishText}</p>}

      <div className="mt-5 max-w-2xl space-y-4">
        <div>
          <label htmlFor="pitch" className="label">{L.pitch}</label>
          <textarea
            id="pitch"
            rows={3}
            maxLength={MAX}
            className="field"
            placeholder={L.pitchPh}
            value={form.pitch}
            onChange={(e) => setForm({ ...form, pitch: e.target.value })}
          />
          <p className={`hint mt-1 num ${len > 0 && !valid ? 'text-signal' : ''}`}>{fmt(L.pitchHint, { n: len })}</p>
        </div>
        {(['show_score', 'share_files'] as const).map((k) => (
          <label key={k} className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="mt-1 size-4 accent-royal" checked={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.checked })} />
            <span>{k === 'show_score' ? L.showScore : L.shareFiles}</span>
          </label>
        ))}
        {msg && <p className={`text-[15px] ${msg.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-signal'}`} role="status">{msg.text}</p>}
        <div className="flex flex-wrap gap-3">
          <button onClick={save} disabled={busy || !valid || !dirty} className="btn-primary">
            {pub ? L.save : L.publish}
          </button>
          {pub ? (
            <button onClick={remove} disabled={busy} className="btn-ghost text-signal">{L.unpublish}</button>
          ) : (
            <button onClick={() => setOpen(false)} disabled={busy} className="btn-ghost">{t.common.back}</button>
          )}
        </div>
      </div>
    </section>
  )
}
