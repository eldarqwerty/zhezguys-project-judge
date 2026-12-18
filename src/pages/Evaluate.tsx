import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Lightbulb } from 'lucide-react'
import { fmt, useI18n } from '../i18n'
import { backend } from '../lib/backend'
import { CATEGORIES } from '../lib/rubric'
import { IMAGE_TYPES, MAX_FILE_BYTES, MAX_IMAGES, MAX_PDFS, PDF_TYPES, prepareImage } from '../lib/files'
import type { ProblemScope, ProjectSections, ProjectStage, UploadedFile } from '../lib/types'
import { Page } from '../components/Layout'
import { Dropzone } from '../components/Dropzone'

const DRAFT_KEY = 'zg-draft'
const MIN_CHARS = 300

interface Draft {
  title: string
  scope: ProblemScope
  stage: ProjectStage
  sections: ProjectSections
}

const emptyDraft: Draft = {
  title: '',
  scope: 'local',
  stage: 'prototype',
  sections: { identify: '', design: '', create: '', iterate: '', communicate: '' },
}

function loadDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null')
    return d ? { ...emptyDraft, ...d, sections: { ...emptyDraft.sections, ...d.sections } } : emptyDraft
  } catch {
    return emptyDraft
  }
}

/** Rotating rubric tips shown while the AI judge works: useful instead of fake progress. */
function Tips() {
  const { t } = useI18n()
  const tips = t.evaluate.tips
  const [i, setI] = useState(() => Math.floor(Math.random() * tips.length))
  useEffect(() => {
    const id = setInterval(() => setI((n) => (n + 1) % tips.length), 7000)
    return () => clearInterval(id)
  }, [tips.length])
  return (
    <aside className="mt-10 max-w-xl rounded-lg bg-surface p-5" aria-live="polite">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-muted">
        <Lightbulb size={15} className="text-gold" />{t.evaluate.tipsTitle}
      </p>
      <p key={i} className="fade mt-2 min-h-[3.2em] text-[16px] leading-snug">{tips[i]}</p>
    </aside>
  )
}

type Phase = { kind: 'form' } | { kind: 'upload'; n: number; m: number } | { kind: 'judge'; since: number }

export function EvaluatePage() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(loadDraft)
  const [pdfs, setPdfs] = useState<File[]>([])
  const [images, setImages] = useState<File[]>([])
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'form' })
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [draft])

  useEffect(() => {
    if (phase.kind !== 'judge') return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [phase.kind])

  const chars = useMemo(() => Object.values(draft.sections).join('').trim().length, [draft.sections])

  const addFiles = (kind: 'pdf' | 'image') => (incoming: File[]) => {
    const allowed = kind === 'pdf' ? PDF_TYPES : IMAGE_TYPES
    const max = kind === 'pdf' ? MAX_PDFS : MAX_IMAGES
    const current = kind === 'pdf' ? pdfs : images
    const ok: File[] = []
    for (const f of incoming) {
      if (!allowed.includes(f.type)) { setError(fmt(t.evaluate.errFileType, { name: f.name })); continue }
      if (f.size > MAX_FILE_BYTES) { setError(fmt(t.evaluate.errFileSize, { name: f.name })); continue }
      if (current.length + ok.length >= max) { setError(fmt(t.evaluate.errTooMany, { max })); break }
      ok.push(f)
    }
    if (ok.length) {
      setError('')
      ;(kind === 'pdf' ? setPdfs : setImages)([...current, ...ok])
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!draft.title.trim()) return setError(t.evaluate.needTitle)
    if (chars < MIN_CHARS && pdfs.length === 0) return setError(t.evaluate.needMore)
    setError('')
    try {
      const all = [...pdfs.map((f) => ({ f, kind: 'pdf' as const })), ...images.map((f) => ({ f, kind: 'image' as const }))]
      const uploaded: UploadedFile[] = []
      for (let i = 0; i < all.length; i++) {
        setPhase({ kind: 'upload', n: i + 1, m: all.length })
        const file = all[i].kind === 'image' ? await prepareImage(all[i].f) : all[i].f
        uploaded.push(await backend.uploadFile(file, all[i].kind))
      }
      setPhase({ kind: 'judge', since: Date.now() })
      setNow(Date.now())
      const ev = await backend.evaluate({
        project_title: draft.title.trim(),
        problem_scope: draft.scope,
        project_stage: draft.stage,
        sections: draft.sections,
        files: uploaded,
        language: lang,
      })
      localStorage.removeItem(DRAFT_KEY)
      // A repeated submission returns the earlier report: no reveal animation, explain why instead.
      navigate(`/result/${ev.id}`, { state: { fresh: !ev.reused, reused: !!ev.reused } })
    } catch (err) {
      const code = (err as { code?: string }).code
      const msg = err instanceof Error ? err.message : String(err)
      setError(code === 'daily_limit' ? t.evaluate.errLimit : code === 'global_limit' ? t.evaluate.errGlobalLimit : fmt(t.evaluate.errGeneric, { msg }))
      setPhase({ kind: 'form' })
    }
  }

  if (phase.kind !== 'form') {
    const seconds = phase.kind === 'judge' ? Math.max(0, Math.round((now - phase.since) / 1000)) : 0
    return (
      <Page className="max-w-2xl">
        <div className="py-16" role="status" aria-live="polite">
          <div className="flex items-center gap-4">
            <span className="size-7 animate-spin rounded-full border-[3px] border-line border-t-royal dark:border-t-l3" />
            <h1 className="display text-[34px] sm:text-[42px]">
              {phase.kind === 'upload' ? fmt(t.evaluate.uploading, { n: phase.n, m: phase.m }) : t.evaluate.judging}
            </h1>
          </div>
          {phase.kind === 'judge' && (
            <p className="mt-4 text-muted">
              {t.evaluate.judgingHint} <span className="num font-semibold text-fg">{fmt(t.evaluate.elapsed, { s: seconds })}</span>
            </p>
          )}
          <dl className="mt-10 grid max-w-md grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-line pt-5 text-[15px]">
            <dt className="text-muted">{t.evaluate.projectTitle}</dt>
            <dd className="font-semibold">{draft.title}</dd>
            <dt className="text-muted">{t.evaluate.description}</dt>
            <dd className="num">{fmt(t.evaluate.chars, { n: chars })}</dd>
            <dt className="text-muted">{t.evaluate.files}</dt>
            <dd className="num">PDF {pdfs.length}, PNG/JPG {images.length}</dd>
          </dl>
          {phase.kind === 'judge' && <Tips />}
        </div>
      </Page>
    )
  }

  const setSection = (k: keyof ProjectSections) => (v: string) => setDraft((d) => ({ ...d, sections: { ...d.sections, [k]: v } }))
  const stages: ProjectStage[] = ['concept', 'prototype', 'mvp']

  return (
    <Page className="max-w-4xl">
      <h1 className="display text-[44px] sm:text-[56px]">{t.evaluate.title}</h1>
      <p className="mt-3 max-w-[64ch] text-muted">{t.evaluate.intro}</p>

      <form onSubmit={submit} className="mt-10 space-y-12" noValidate>
        <section className="space-y-6">
          <h2 className="border-b border-line pb-2 text-[22px] font-bold">{t.evaluate.project}</h2>
          <div>
            <label className="label" htmlFor="title">{t.evaluate.projectTitle}</label>
            <input id="title" className="field text-[17px]" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={t.evaluate.projectTitlePh} maxLength={160} />
          </div>

          <fieldset>
            <legend className="label">{t.evaluate.scope}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(['local', 'global'] as const).map((s) => (
                <label key={s} className={`flex cursor-pointer items-center gap-3 rounded-md border px-4 py-3 ${draft.scope === s ? 'border-royal bg-l2/35 dark:border-l3 dark:bg-l3/10' : 'border-line hover:bg-surface'}`}>
                  <input type="radio" name="scope" checked={draft.scope === s} onChange={() => setDraft({ ...draft, scope: s })} className="size-4 accent-royal" />
                  <span className="font-medium">{s === 'local' ? t.evaluate.scopeLocal : t.evaluate.scopeGlobal}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">{t.evaluate.stage}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {stages.map((s) => (
                <label key={s} className={`flex cursor-pointer gap-3 rounded-md border px-4 py-3 ${draft.stage === s ? 'border-royal bg-l2/35 dark:border-l3 dark:bg-l3/10' : 'border-line hover:bg-surface'}`}>
                  <input type="radio" name="stage" checked={draft.stage === s} onChange={() => setDraft({ ...draft, stage: s })} className="mt-1 size-4 shrink-0 accent-royal" />
                  <span>
                    <span className="block font-semibold leading-snug">{t.evaluate.stages[s].t}</span>
                    <span className="hint">{t.evaluate.stages[s].d}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <section className="space-y-7">
          <div className="flex items-baseline justify-between gap-4 border-b border-line pb-2">
            <h2 className="text-[22px] font-bold">{t.evaluate.description}</h2>
            <span className={`num text-sm ${chars >= MIN_CHARS ? 'text-muted' : 'text-signal'}`}>{fmt(t.evaluate.chars, { n: chars })}</span>
          </div>
          {CATEGORIES.map((c) => (
            <div key={c.id}>
              <label htmlFor={`s-${c.id}`} className="mb-1.5 flex flex-wrap items-baseline gap-x-2">
                <span className="display text-[22px] text-rubric dark:text-l3">{c.name}</span>
                <span className="font-semibold">{t.evaluate.sections[c.id].t}</span>
              </label>
              <textarea
                id={`s-${c.id}`}
                className="field min-h-32 resize-y leading-relaxed"
                rows={5}
                value={draft.sections[c.id]}
                onChange={(e) => setSection(c.id)(e.target.value)}
                placeholder={t.evaluate.sections[c.id].ph}
                maxLength={6000}
              />
            </div>
          ))}
          <p className="hint">{t.evaluate.draft}</p>
        </section>

        <section className="space-y-5">
          <h2 className="border-b border-line pb-2 text-[22px] font-bold">{t.evaluate.files}</h2>
          <Dropzone kind="pdf" accept={PDF_TYPES} multiple={MAX_PDFS} files={pdfs} onAdd={addFiles('pdf')} onRemove={(i) => setPdfs(pdfs.filter((_, j) => j !== i))} title={t.evaluate.pdfZone} hint={t.evaluate.pdfHint} browse={t.evaluate.browse} removeLabel={t.evaluate.remove} />
          <Dropzone kind="image" accept={IMAGE_TYPES} multiple={MAX_IMAGES} files={images} onAdd={addFiles('image')} onRemove={(i) => setImages(images.filter((_, j) => j !== i))} title={t.evaluate.imgZone} hint={t.evaluate.imgHint} browse={t.evaluate.browse} removeLabel={t.evaluate.remove} />
        </section>

        <div className="space-y-3 border-t border-line pt-6">
          {error && <p className="rounded-md border border-signal/40 bg-signal/10 px-3 py-2.5 text-signal" role="alert">{error}</p>}
          <button type="submit" className="btn-primary w-full py-3.5 text-[17px] sm:w-auto sm:px-8">{t.evaluate.submit}</button>
          <p className="hint max-w-[70ch]">{t.result.disclaimerShort}</p>
        </div>
      </form>
    </Page>
  )
}
