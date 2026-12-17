import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play, Printer, RotateCcw, SkipForward } from 'lucide-react'
import { fmt, useI18n } from '../i18n'
import { CRITERIA, totals } from '../lib/rubric'
import type { CriterionId } from '../lib/types'
import { Page } from '../components/Layout'
import { Logo } from '../components/Logo'
import { RubricSheet, type SheetValue, type SheetValues } from '../components/RubricSheet'
import { CoreValuesMark } from '../components/CoreValuesMark'

const KEY = 'zg-judge-sheet'
const PHASE_SECONDS = 300

interface Sheet {
  teamNo: string
  teamName: string
  room: string
  scores: SheetValues
  notes: string
}
const emptySheet: Sheet = { teamNo: '', teamName: '', room: '', scores: {}, notes: '' }

type Phase = 'presentation' | 'qa'

function beep() {
  try {
    const ctx = new AudioContext()
    ;[0, 0.35, 0.7].forEach((at) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.25, ctx.currentTime + at)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + 0.25)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + at)
      o.stop(ctx.currentTime + at + 0.26)
    })
  } catch {
    /* audio unavailable */
  }
}

function useTimer() {
  const [phase, setPhase] = useState<Phase>('presentation')
  const [left, setLeft] = useState(PHASE_SECONDS)
  const [running, setRunning] = useState(false)
  const [epoch, setEpoch] = useState(0)
  const endAt = useRef<number | null>(null)

  useEffect(() => {
    if (!running) return
    endAt.current = Date.now() + left * 1000
    const id = setInterval(() => {
      const rest = Math.max(0, Math.round((endAt.current! - Date.now()) / 1000))
      setLeft(rest)
      if (rest === 0) {
        setRunning(false)
        beep()
      }
    }, 250)
    return () => clearInterval(id)
    // `left` is read only when (re)starting: a new epoch means a reset happened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, epoch])

  const reset = useCallback((p: Phase = phase) => {
    setRunning(false)
    setPhase(p)
    setLeft(PHASE_SECONDS)
    setEpoch((e) => e + 1)
  }, [phase])

  return { phase, left, running, setRunning, reset }
}

export function JudgePage() {
  const { t, pick } = useI18n()
  const [sheet, setSheet] = useState<Sheet>(() => {
    try {
      return { ...emptySheet, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
    } catch {
      return emptySheet
    }
  })
  const timer = useTimer()

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(sheet))
  }, [sheet])

  const onChange = (id: CriterionId, patch: SheetValue) =>
    setSheet((s) => ({ ...s, scores: { ...s.scores, [id]: { ...s.scores[id], ...patch } } }))

  const { total, coreValues } = totals(sheet.scores as Record<CriterionId, { score: 1 | 2 | 3 | 4 }>)
  const unscored = CRITERIA.filter((c) => !sheet.scores[c.id]?.score).length
  const missingComments = CRITERIA.filter((c) => sheet.scores[c.id]?.score === 4 && !sheet.scores[c.id]?.exceeds_comment?.trim())

  const mm = String(Math.floor(timer.left / 60)).padStart(1, '0')
  const ss = String(timer.left % 60).padStart(2, '0')
  const urgent = timer.left <= 60
  const done = timer.left === 0

  return (
    <Page>
      <div className="no-print">
        <h1 className="display text-[44px] sm:text-[56px]">{t.judge.title}</h1>
        <p className="mt-2 max-w-[70ch] text-muted">{t.judge.intro}</p>
      </div>

      {/* Timer */}
      <section className="no-print sticky top-16 z-10 -mx-4 mt-8 border-y border-line bg-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-lg sm:border sm:px-5" aria-label="Timer">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex rounded-md border border-line p-0.5" role="tablist">
            {(['presentation', 'qa'] as Phase[]).map((p) => (
              <button key={p} role="tab" aria-selected={timer.phase === p} onClick={() => timer.reset(p)}
                className={`rounded-[5px] px-3 py-1.5 text-[15px] font-semibold ${timer.phase === p ? 'bg-royal text-white dark:bg-l3 dark:text-ink' : 'text-muted hover:text-fg'}`}>
                {p === 'presentation' ? t.judge.presentation : t.judge.qa}
              </button>
            ))}
          </div>
          <div className={`display num text-[56px] leading-none sm:text-[64px] ${done ? 'text-signal' : urgent ? 'text-amber-500' : ''}`} aria-live={done ? 'assertive' : 'off'}>
            {done ? t.judge.timeUp : `${mm}:${ss}`}
          </div>
          <div className="flex gap-2">
            <button onClick={() => timer.setRunning(!timer.running)} disabled={done} className="btn-primary min-w-28">
              {timer.running ? <><Pause size={18} />{t.judge.pause}</> : <><Play size={18} />{t.judge.start}</>}
            </button>
            <button onClick={() => timer.reset()} className="btn-ghost" aria-label={t.judge.reset} title={t.judge.reset}><RotateCcw size={18} /></button>
            {timer.phase === 'presentation' && (
              <button onClick={() => { timer.reset('qa'); timer.setRunning(true) }} className="btn-ghost"><SkipForward size={18} /><span className="hidden sm:inline">{t.judge.next}</span></button>
            )}
          </div>
          <div className="ml-auto flex items-baseline gap-5">
            <div className="display num text-[34px] leading-none">{total}<span className="text-[18px] text-muted"> / 40</span></div>
            <div className="display num flex items-center gap-1 text-[26px] leading-none text-rubric dark:text-l3">
              <CoreValuesMark size={18} />{coreValues}<span className="text-[16px] text-muted"> / 20</span>
            </div>
          </div>
        </div>
      </section>

      {/* Sheet header, as on the paper form */}
      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <Logo size={52} />
          <span className="display text-[34px] text-royal dark:text-l3">Innovation Project</span>
        </div>
        <div className="grid flex-1 grid-cols-[0.6fr_1.4fr] gap-2 sm:grid-cols-[0.6fr_1.4fr_1fr]">
          {([['teamNo', t.judge.teamNo], ['teamName', t.judge.teamName], ['room', t.judge.room]] as const).map(([k, label]) => (
            <label key={k} className={`rounded-lg border-[1.5px] border-fg/70 px-3 pb-1.5 pt-1 ${k === 'room' ? 'col-span-2 sm:col-span-1' : ''}`}>
              <span className="block text-[12px] text-muted">{label}</span>
              <input value={sheet[k]} onChange={(e) => setSheet({ ...sheet, [k]: e.target.value })} className="w-full bg-transparent text-[17px] font-semibold outline-none" />
            </label>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <RubricSheet values={sheet.scores} editable onChange={onChange} />
      </div>

      <div className="mt-6">
        <label htmlFor="notes" className="label">{t.judge.notes}</label>
        <textarea id="notes" rows={4} className="field" value={sheet.notes} onChange={(e) => setSheet({ ...sheet, notes: e.target.value })} />
      </div>

      <div className="no-print mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <button onClick={() => window.print()} className="btn-primary"><Printer size={18} />{t.judge.print}</button>
        <button onClick={() => { if (confirm(t.judge.clearConfirm)) setSheet(emptySheet) }} className="btn-ghost">{t.judge.clear}</button>
        <div className="text-[15px] sm:ml-auto">
          {unscored > 0 && <span className="text-muted">{fmt(t.judge.unscored, { n: unscored })}</span>}
          {missingComments.length > 0 && (
            <span className="ml-3 font-semibold text-amber-600 dark:text-amber-400">
              {t.judge.exceedsNeeded}: {missingComments.map((c) => pick(c.label)).join(', ')}
            </span>
          )}
        </div>
      </div>
    </Page>
  )
}
