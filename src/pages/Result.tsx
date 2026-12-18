import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Copy, FileText, Info, Languages, Printer, Repeat } from 'lucide-react'
import { localizeEvaluation } from '../lib/localize'
import { fmt, useI18n } from '../i18n'
import { backend } from '../lib/backend'
import { CATEGORIES, totals } from '../lib/rubric'
import type { Evaluation, UploadedFile } from '../lib/types'
import type { Dict } from '../i18n/en'
import { Logo } from '../components/Logo'
import { Page, Spinner } from '../components/Layout'
import { RubricSheet } from '../components/RubricSheet'
import { Radar } from '../components/Radar'
import { LocalBadge, StageBadge, ThemeBadge } from '../components/Badges'
import { CoreValuesMark } from '../components/CoreValuesMark'
import { PublishPanel } from '../components/PublishPanel'
import { Comments } from '../components/Comments'
import { useAuth } from '../context/auth'
import type { Publication } from '../lib/types'
import { CountUp, prefersReducedMotion, useInView } from '../components/Motion'

const dateFmt = (iso: string, lang: string) =>
  new Date(iso).toLocaleString(lang === 'kk' ? 'kk-KZ' : lang === 'ru' ? 'ru-RU' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })

function HeaderBox({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div className={`min-w-0 rounded-lg border-[1.5px] border-fg/70 px-3 pb-2.5 pt-1.5 ${className}`}>
      <div className="text-[12px] text-muted">{label}</div>
      <div className="mt-0.5 text-[16px] font-semibold leading-snug break-words">{value || '—'}</div>
    </div>
  )
}

function Score({ label, value, max, big = false, icon, run = false, delay = 0 }: { label: string; value: number; max: number; big?: boolean; icon?: React.ReactNode; run?: boolean; delay?: number }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-[14px] text-muted">{icon}{label}</div>
      <div className={`display num mt-1 leading-none ${big ? 'text-[76px] text-royal sm:text-[92px] dark:text-l3' : 'text-[46px] sm:text-[52px]'}`}>
        <CountUp value={value} run={run} delay={delay} />
        <span className={`text-muted ${big ? 'text-[36px] sm:text-[42px]' : 'text-[24px]'}`}> / {max}</span>
      </div>
    </div>
  )
}

function FileList({ files }: { files: UploadedFile[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    let alive = true
    Promise.all(files.map(async (f) => [f.path, await backend.fileUrl(f.path).catch(() => '')] as const)).then((pairs) => {
      if (alive) setUrls(Object.fromEntries(pairs))
    })
    return () => { alive = false }
  }, [files])
  const images = files.filter((f) => f.kind === 'image')
  const pdfs = files.filter((f) => f.kind === 'pdf')
  return (
    <div className="space-y-3">
      {pdfs.map((f) => (
        <a key={f.path} href={urls[f.path] || undefined} target="_blank" rel="noopener" className="flex items-center gap-2 text-[15px] hover:underline">
          <FileText size={18} className="text-signal" /> {f.name}
        </a>
      ))}
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {images.map((f) => (
            <a key={f.path} href={urls[f.path] || undefined} target="_blank" rel="noopener" className="aspect-square overflow-hidden rounded-md border border-line bg-surface">
              {urls[f.path] && <img src={urls[f.path]} alt={f.name} className="size-full object-cover" />}
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

function shortReport(ev: Evaluation, t: Dict) {
  const f = ev.ai_feedback
  const byCat = totals(ev.rubric_scores).byCategory
  const themeIcon = { aligned: '✅', partial: '⚠️', off_topic: '❌' }[ev.theme_match]
  const lines = [
    `ZHEZGUYS AI Evaluator, ${t.app.season}`,
    `${ev.team_name}${ev.team_number ? ` #${ev.team_number}` : ''}: «${ev.project_title}»`,
    '',
    `${t.result.ip}: ${ev.total_score}/40`,
    `${t.result.cv}: ${ev.core_values_score}/20`,
    `${t.result.effectiveness}: ${ev.effectiveness_score}/10, ${t.result.scalability}: ${ev.scalability_score}/10`,
    [`${themeIcon} ${t.result.theme[ev.theme_match]}`, ev.is_local_impact && `🌍 ${t.result.local}`, f.stage?.mvp_bonus && `🚀 ${t.result.mvp}`].filter(Boolean).join('  '),
    CATEGORIES.map((c) => `${c.name} ${byCat[c.id]}/8`).join(' | '),
    '',
    `${t.result.top3}:`,
    ...(f.top3_to_exceeds ?? []).map((s, i) => `${i + 1}. ${s}`),
    '',
    `ℹ️ ${t.result.disclaimerShort}`,
  ]
  return lines.join('\n')
}

export function ResultPage() {
  const { id } = useParams()
  const { t, lang } = useI18n()
  const [ev, setEv] = useState<Evaluation | null | undefined>(undefined)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const { profile } = useAuth()
  const [pub, setPub] = useState<Publication | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  // Play the reveal once, right after an evaluation. Opening the report later shows it instantly.
  const [fresh] = useState(() => !!(location.state as { fresh?: boolean } | null)?.fresh && !prefersReducedMotion())
  const [reused] = useState(() => !!(location.state as { reused?: boolean } | null)?.reused)
  const [translating, setTranslating] = useState(false)
  const [translateError, setTranslateError] = useState('')
  const [radarRef, radarSeen] = useInView<HTMLElement>(fresh)
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!id) return
    backend.getEvaluation(id).then(setEv).catch((e) => { setError(String(e.message ?? e)); setEv(null) })
    backend.publicationForEvaluation(id).then(setPub).catch(() => setPub(null))
  }, [id])

  if (ev === undefined) return <Page><Spinner label={t.common.loading} /></Page>
  if (!ev) return <Page><p className="py-16 text-muted">{error || t.result.notFound}</p></Page>

  // AI texts in the interface language when a translation was saved; scores are the same.
  const original = ev
  const view = localizeEvaluation(ev, lang)
  const f = view.ai_feedback
  const needsTranslation = !f.demo && !!f.language && f.language !== lang && !original.ai_feedback.translations?.[lang]
  const translate = async () => {
    setTranslating(true)
    setTranslateError('')
    try {
      setEv(await backend.translateEvaluation(original.id, lang))
    } catch (e) {
      setTranslateError(e instanceof Error ? e.message : String(e))
    } finally {
      setTranslating(false)
    }
  }
  const byCat = totals(ev.rubric_scores).byCategory
  const isOwner = ev.user_id === profile?.id
  // Accepted teams see files only if the owner chose to share them (the database enforces the same rule).
  const filesVisible = isOwner || !!profile?.is_admin || !!pub?.share_files
  const copy = async () => {
    await navigator.clipboard.writeText(shortReport(view, t))
    setCopied(true)
    setTimeout(() => setCopied(false), 2200)
  }

  return (
    <Page>
      {reused && (
        <p className="no-print mb-4 flex items-start gap-2 rounded-md border border-line bg-surface px-3 py-2.5 text-[15px]">
          <Repeat size={17} className="mt-0.5 shrink-0 text-muted" />{t.result.reused}
        </p>
      )}
      {needsTranslation && (
        <div className="no-print mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-royal/30 bg-l2/25 px-3 py-2.5 text-[15px] dark:border-l3/40 dark:bg-l3/10">
          <Languages size={18} className="shrink-0 text-royal dark:text-l3" />
          <span>{fmt(t.result.reportLang, { lang: t.result.langNames[f.language!] })}</span>
          <button onClick={translate} disabled={translating} className="btn-primary py-1.5 text-[14px]">
            {translating ? t.result.translating : t.result.translate}
          </button>
          {translateError && <span className="w-full text-[14px] text-signal">{translateError}</span>}
        </div>
      )}
      {!isOwner && pub && (
        <p className="no-print mb-6 rounded-md border border-royal/30 bg-l2/30 px-3 py-2 text-[15px] dark:border-l3/40 dark:bg-l3/10">
          {fmt(t.library.sharedBy, { team: pub.team_name })}
        </p>
      )}
      {f.demo && (
        <p className="no-print mb-6 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[15px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">{t.result.sample}</p>
      )}

      {/* Sheet header, modelled on the official rubric form */}
      <header className="avoid-break flex flex-col gap-5">
        <div className="flex shrink-0 items-center gap-3">
          <Logo size={64} />
          <div>
            <div className="display text-[36px] text-royal sm:text-[44px] dark:text-l3">Innovation Project</div>
            <div className="text-[13px] text-muted">FIRST LEGO League Challenge, {t.app.season}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[0.55fr_1fr_2fr_1fr]">
          <HeaderBox label={t.result.teamNo} value={ev.team_number ?? ''} />
          <HeaderBox label={t.result.teamName} value={ev.team_name} />
          <HeaderBox label={t.result.project} value={ev.project_title} className="col-span-2 sm:col-span-1" />
          <HeaderBox label={t.result.date} value={dateFmt(ev.created_at, lang)} className="col-span-2 sm:col-span-1" />
        </div>
      </header>

      {ev.theme_match === 'off_topic' && (
        <div className="avoid-break mt-8 rounded-lg border-2 border-signal bg-signal/8 p-5" role="alert">
          <h2 className="display text-[28px] text-signal">{t.result.offWarning}</h2>
          {f.disqualification_risk && <p className="mt-2 max-w-[70ch]">{f.disqualification_risk}</p>}
          {f.theme?.how_to_deepen && (
            <p className="mt-3 max-w-[70ch]"><span className="font-semibold">{t.result.deepen}: </span>{f.theme.how_to_deepen}</p>
          )}
        </div>
      )}

      <div className="mt-8 flex flex-wrap gap-2">
        <ThemeBadge match={ev.theme_match} />
        {ev.is_local_impact && <LocalBadge />}
        {(f.stage?.mvp_bonus || f.stage?.prototype_validated) && <StageBadge mvp={!!f.stage.mvp_bonus} />}
      </div>

      {/* Scores */}
      <div className="print-grid-4 avoid-break mt-8 grid grid-cols-2 gap-x-6 gap-y-6 border-y border-line py-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:divide-x lg:divide-line [&>*]:lg:pl-6 [&>*:first-child]:lg:pl-0">
        <div className="col-span-2 lg:col-span-1"><Score big run={fresh} label={t.result.ip} value={ev.total_score} max={40} /></div>
        <Score run={fresh} delay={120} label={t.result.cv} value={ev.core_values_score} max={20} icon={<CoreValuesMark size={16} className="text-rubric dark:text-l3" />} />
        <Score run={fresh} delay={200} label={t.result.effectiveness} value={ev.effectiveness_score} max={10} />
        <Score run={fresh} delay={280} label={t.result.scalability} value={ev.scalability_score} max={10} />
      </div>

      <p className="mt-3 flex max-w-[80ch] items-start gap-2 text-[13.5px] leading-snug text-muted">
        <Info size={15} className="mt-0.5 shrink-0" />
        {t.result.disclaimer}
      </p>

      {/* Summary + radar */}
      <section className="print-grid-radar mt-10 grid items-start gap-10 lg:grid-cols-[1fr_400px]">
        <div>
          <h2 className="display text-[30px]">{t.result.summary}</h2>
          <p className="mt-3 max-w-[68ch] text-[17px] leading-relaxed">{f.summary}</p>
          <dl className="mt-6 space-y-4 text-[15px]">
            {f.theme?.explanation && (
              <div><dt className="font-semibold">BIOGLOW</dt><dd className="max-w-[68ch] text-muted">{f.theme.explanation}{ev.theme_match === 'partial' && f.theme.how_to_deepen ? ` ${f.theme.how_to_deepen}` : ''}</dd></div>
            )}
            {f.local_impact?.explanation && (
              <div><dt className="font-semibold">{ev.is_local_impact ? t.result.local : t.common.global}</dt><dd className="max-w-[68ch] text-muted">{f.local_impact.explanation}</dd></div>
            )}
            {f.stage?.explanation && (
              <div><dt className="font-semibold">{f.stage.mvp_bonus ? t.result.mvp : f.stage.prototype_validated ? t.result.prototype : `${t.evaluate.stage}: ${t.evaluate.stages[ev.project_stage].t}`}</dt><dd className="max-w-[68ch] text-muted">{f.stage.explanation}</dd></div>
            )}
          </dl>
        </div>
        <figure ref={radarRef}>
          <figcaption className="mb-1 text-[15px] font-semibold">{t.result.radar}</figcaption>
          <Radar values={byCat} size={400} grow={fresh && radarSeen} />
          <p className="hint mt-1">{t.result.radarNote}</p>
        </figure>
      </section>

      {/* Rubric */}
      <section className="print-page-break mt-14">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <h2 className="display text-[30px]">{t.result.rubric}</h2>
          <p className="flex items-center gap-1.5 text-sm text-muted"><CoreValuesMark size={16} className="text-rubric dark:text-l3" />{t.result.coreValuesNote}</p>
        </div>
        <RubricSheet values={view.rubric_scores} showJustification whyLabel={t.result.why} reveal={fresh} />
      </section>

      {/* Feedback */}
      <section className="mt-14 grid gap-10 lg:grid-cols-2">
        <div className="avoid-break">
          <h2 className="border-b-[3px] border-glow pb-2 text-[21px] font-bold">{t.result.strengths}</h2>
          <ul className="mt-4 space-y-2.5">
            {(f.strengths ?? []).map((s, i) => <li key={i} className="flex gap-2.5"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-glow" />{s}</li>)}
          </ul>
        </div>
        <div className="avoid-break">
          <h2 className="border-b-[3px] border-signal pb-2 text-[21px] font-bold">{t.result.risks}</h2>
          <ul className="mt-4 space-y-2.5">
            {(f.risks ?? []).map((s, i) => <li key={i} className="flex gap-2.5"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-signal" />{s}</li>)}
          </ul>
          <dl className="mt-5 space-y-3 text-[15px]">
            <div>
              <dt className="font-semibold">{t.result.effectiveness} <span className="num">{ev.effectiveness_score}/10</span></dt>
              <dd className="text-muted">{f.effectiveness?.explanation}</dd>
              {(f.effectiveness?.bottlenecks?.length ?? 0) > 0 && (
                <dd className="mt-1.5"><span className="font-medium">{t.result.bottlenecks}: </span><span className="text-muted">{f.effectiveness.bottlenecks.join('; ')}</span></dd>
              )}
            </div>
            <div>
              <dt className="font-semibold">{t.result.scalability} <span className="num">{ev.scalability_score}/10</span></dt>
              <dd className="text-muted">{f.scalability?.explanation}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="avoid-break mt-12">
        <h2 className="border-b-[3px] border-royal pb-2 text-[21px] font-bold dark:border-l3">{t.result.plan}</h2>
        <div className="mt-4 divide-y divide-line">
          {CATEGORIES.map((c) => {
            const items = (f.improvements ?? []).filter((i) => i.category === c.id)
            if (!items.length) return null
            return (
              <div key={c.id} className="grid gap-1 py-3 sm:grid-cols-[150px_1fr] sm:gap-4">
                <div className="display text-[20px] text-rubric dark:text-l3">{c.name}</div>
                <ul className="space-y-1.5">{items.map((i, k) => <li key={k} className="max-w-[72ch]">{i.advice}</li>)}</ul>
              </div>
            )
          })}
        </div>
      </section>

      {(f.top3_to_exceeds?.length ?? 0) > 0 && (
        <section className="avoid-break mt-10 rounded-lg bg-l4 p-6 text-white sm:p-8">
          <h2 className="display text-[28px] sm:text-[34px]">{t.result.top3}</h2>
          <ol className="mt-5 grid gap-5 sm:grid-cols-3">
            {f.top3_to_exceeds.map((s, i) => (
              <li key={i} className="border-t border-white/30 pt-3">
                <div className="display num text-[40px] leading-none text-gold">{i + 1}</div>
                <p className="mt-2 text-[16px] leading-snug">{s}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {ev.file_urls?.length > 0 && (
        <section className="no-print mt-12">
          <h2 className="mb-3 text-[19px] font-bold">{t.result.files}</h2>
          {filesVisible ? <FileList files={ev.file_urls} /> : <p className="text-muted">{t.library.filesNotShared}</p>}
        </section>
      )}

      {isOwner && <PublishPanel evaluationId={ev.id} pub={pub} onChange={setPub} />}
      {pub && <Comments pub={pub} />}

      <div className="no-print mt-12 flex flex-wrap gap-3 border-t border-line pt-6">
        <button onClick={() => window.print()} className="btn-primary"><Printer size={18} />{t.result.print}</button>
        <button onClick={copy} className="btn-ghost"><Copy size={18} />{copied ? t.result.copied : t.result.copy}</button>
        {isOwner && <Link to="/evaluate" className="btn-ghost">{t.result.newEval}</Link>}
      </div>

      <p className="print-only mt-10 border-t border-line pt-3 text-[9pt] text-muted">
        © 2026 ZHEZGUYS. {t.app.legal} {f.model && f.model !== 'sample' ? fmt('AI model: {m}.', { m: f.model }) : ''}
      </p>
    </Page>
  )
}
