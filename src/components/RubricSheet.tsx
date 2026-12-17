import { Check } from 'lucide-react'
import { CATEGORIES, CRITERIA, EXCEEDS_QUESTION, LEVEL_NAMES, criteriaOf, type CriterionDef } from '../lib/rubric'
import type { CategoryId, CriterionId, Level } from '../lib/types'
import { useI18n } from '../i18n'
import { CoreValuesMark } from './CoreValuesMark'
import { useInView } from './Motion'

export interface SheetValue {
  score?: Level
  justification?: string
  exceeds_comment?: string
}
export type SheetValues = Partial<Record<CriterionId, SheetValue>>

interface Props {
  values: SheetValues
  editable?: boolean
  onChange?: (id: CriterionId, patch: SheetValue) => void
  showJustification?: boolean
  whyLabel?: string
  /** Render only these categories (used for excerpts) */
  only?: CategoryId[]
  /** Fill the selected cells row by row once the sheet scrolls into view (fresh report only) */
  reveal?: boolean
}

const LEVELS: Level[] = [1, 2, 3, 4]

export const levelBg: Record<Level, string> = {
  1: 'bg-l1 text-ink',
  2: 'bg-l2 text-ink',
  3: 'bg-l3 text-ink',
  4: 'bg-l4 text-white',
}

function Box({ checked, core, level }: { checked: boolean; core: boolean; level: Level }) {
  const onDark = level === 4
  if (core) {
    return (
      <span className="relative grid size-[22px] shrink-0 place-items-center">
        <CoreValuesMark size={22} className={checked ? (onDark ? 'text-white' : 'text-royal') : 'text-muted'} />
        {checked && <Check size={11} strokeWidth={4} className={`reveal-check absolute ${onDark ? 'text-white' : 'text-royal'}`} />}
      </span>
    )
  }
  return (
    <span
      className={`grid size-[18px] shrink-0 place-items-center rounded-[3px] border-[1.5px] ${
        checked ? (onDark ? 'border-white bg-white text-royal' : 'border-royal bg-royal text-white') : 'border-muted/70 bg-field'
      }`}
    >
      {checked && <Check size={12} strokeWidth={3.5} className="reveal-check" />}
    </span>
  )
}

function HeaderRow() {
  const { pick } = useI18n()
  return (
    <div className="grid grid-cols-[repeat(3,1fr)_1.15fr] overflow-hidden rounded-t-lg border border-line text-center">
      {LEVELS.map((l) => (
        <div key={l} className={`${levelBg[l]} px-3 py-2.5 ${l > 1 ? 'border-l border-white/40' : ''}`}>
          <div className="display text-[19px] tracking-wide">{pick(LEVEL_NAMES[l]).toUpperCase()}</div>
          <div className="display num text-[19px]">{l}</div>
          {l === 4 && <div className="mt-1 text-[12px] italic opacity-90">{pick(EXCEEDS_QUESTION)}</div>}
        </div>
      ))}
    </div>
  )
}

const rowDelay = (c: CriterionDef) => ({ '--d': `${CRITERIA.indexOf(c) * 70}ms` }) as React.CSSProperties

function DesktopRow({ c, v, editable, onChange, showJustification, whyLabel }: { c: CriterionDef; v?: SheetValue } & Omit<Props, 'values'>) {
  const { pick } = useI18n()
  const selected = v?.score
  const cellBase = 'flex items-start gap-2.5 px-3 py-2.5 text-left text-[14px] leading-snug border-l border-line first:border-l-0'

  return (
    <div className="avoid-break border-x border-b border-line">
      <div className="grid grid-cols-[repeat(3,1fr)_1.15fr]" role={editable ? 'radiogroup' : undefined} aria-label={pick(c.label)}>
        {([1, 2, 3] as Level[]).map((l, i) => {
          const on = selected === l
          const content = (
            <>
              <Box checked={on} core={c.coreValues} level={l} />
              <span>{pick(c.levels[i])}</span>
            </>
          )
          return editable ? (
            <button
              key={l}
              role="radio"
              aria-checked={on}
              onClick={() => onChange?.(c.id, { score: l })}
              className={`${cellBase} transition-colors duration-150 ${on ? levelBg[l] : 'hover:bg-surface'}`}
            >
              {content}
            </button>
          ) : (
            <div key={l} className={`${cellBase} ${on ? `${levelBg[l]} reveal-cell` : 'text-muted'}`} style={on ? rowDelay(c) : undefined}>
              {content}
            </div>
          )
        })}
        {/* Exceeds cell */}
        <div className={`${cellBase} flex-col transition-colors duration-150 ${selected === 4 ? `${levelBg[4]} reveal-cell` : ''}`} style={selected === 4 ? rowDelay(c) : undefined}>
          {editable ? (
            <button
              role="radio"
              aria-checked={selected === 4}
              onClick={() => onChange?.(c.id, { score: 4 })}
              className="flex items-center gap-2.5"
              aria-label={`${pick(c.label)}: ${pick(LEVEL_NAMES[4])}`}
            >
              <Box checked={selected === 4} core={c.coreValues} level={4} />
              {selected !== 4 && <span className="text-muted">{pick(LEVEL_NAMES[4])}</span>}
            </button>
          ) : (
            <Box checked={selected === 4} core={c.coreValues} level={4} />
          )}
          {selected === 4 &&
            (editable ? (
              <textarea
                value={v?.exceeds_comment ?? ''}
                onChange={(e) => onChange?.(c.id, { exceeds_comment: e.target.value })}
                rows={2}
                placeholder={pick(EXCEEDS_QUESTION)}
                className={`w-full resize-y rounded border bg-white/95 px-2 py-1.5 text-[13px] text-ink placeholder:text-slate-500 ${
                  v?.exceeds_comment?.trim() ? 'border-white/60' : 'border-gold ring-2 ring-gold/70'
                }`}
              />
            ) : (
              v?.exceeds_comment && <p className="text-[13px] leading-snug">{v.exceeds_comment}</p>
            ))}
        </div>
      </div>
      {showJustification && v?.justification && (
        <p className="border-t border-dashed border-line bg-surface/60 px-3 py-2 text-[13.5px] leading-snug">
          <span className="font-semibold">{whyLabel}: </span>
          <span className="text-muted">{v.justification}</span>
        </p>
      )}
    </div>
  )
}

function MobileBlock({ c, v, editable, onChange, showJustification, whyLabel }: { c: CriterionDef; v?: SheetValue } & Omit<Props, 'values'>) {
  const { pick } = useI18n()
  const s = v?.score
  const descriptor = s ? (s === 4 ? pick(LEVEL_NAMES[4]) : pick(c.levels[s - 1])) : null
  return (
    <div className="avoid-break border-b border-line px-3 py-3.5 last:border-b-0">
      <div className="flex items-center gap-2">
        {c.coreValues && <CoreValuesMark size={18} className="text-rubric" />}
        <span className="font-semibold">{pick(c.label)}</span>
        {!editable && s && (
          <span className={`reveal-cell display num ml-auto rounded px-2 py-0.5 text-[17px] ${levelBg[s]}`} style={rowDelay(c)}>{s}</span>
        )}
      </div>
      {editable && (
        <div className="mt-2.5 grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={pick(c.label)}>
          {LEVELS.map((l) => (
            <button
              key={l}
              role="radio"
              aria-checked={s === l}
              aria-label={pick(LEVEL_NAMES[l])}
              onClick={() => onChange?.(c.id, { score: l })}
              className={`display num h-11 rounded-md border text-[20px] ${s === l ? `${levelBg[l]} border-transparent` : 'border-line text-muted'}`}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      {descriptor && <p className="mt-2 text-[14px] leading-snug text-muted">{descriptor}</p>}
      {s === 4 &&
        (editable ? (
          <textarea
            value={v?.exceeds_comment ?? ''}
            onChange={(e) => onChange?.(c.id, { exceeds_comment: e.target.value })}
            rows={2}
            placeholder={pick(EXCEEDS_QUESTION)}
            className="field mt-2 text-[15px]"
          />
        ) : (
          v?.exceeds_comment && (
            <p className="mt-2 border-l-[3px] border-l4 pl-2.5 text-[14px] leading-snug">
              <span className="font-semibold">{pick(EXCEEDS_QUESTION)} </span>
              {v.exceeds_comment}
            </p>
          )
        ))}
      {showJustification && v?.justification && (
        <p className="mt-2 text-[14px] leading-snug">
          <span className="font-semibold">{whyLabel}: </span>
          <span className="text-muted">{v.justification}</span>
        </p>
      )}
    </div>
  )
}

export function RubricSheet(props: Props) {
  const { pick } = useI18n()
  const { values, only, reveal = false } = props
  const [ref, inView] = useInView<HTMLDivElement>(reveal)
  const cats = only ? CATEGORIES.filter((c) => only.includes(c.id)) : CATEGORIES
  return (
    <div ref={ref} className={reveal ? (inView ? 'reveal-go' : 'reveal-armed') : undefined}>
      {/* Desktop / tablet: the official matrix */}
      <div className="sheet-desktop hidden md:block">
        <HeaderRow />
        {cats.map((cat) => (
          <section key={cat.id} aria-label={cat.name}>
            <div className="avoid-break border-x border-b border-line bg-headrow px-3 py-2">
              <span className="display mr-2 text-[21px] text-rubric dark:text-l3">{cat.name}</span>
              <span className="text-[14px]">{pick(cat.description)}</span>
            </div>
            {criteriaOf(cat.id).map((c) => (
              <DesktopRow key={c.id} c={c} v={values[c.id]} {...props} />
            ))}
          </section>
        ))}
      </div>
      {/* Phones: one block per criterion */}
      <div className="sheet-mobile md:hidden">
        {cats.map((cat) => (
          <section key={cat.id} className="mb-3 overflow-hidden rounded-lg border border-line" aria-label={cat.name}>
            <div className="bg-headrow px-3 py-2.5">
              <div className="display text-[21px] text-rubric dark:text-l3">{cat.name}</div>
              <div className="text-[13.5px] leading-snug">{pick(cat.description)}</div>
            </div>
            {criteriaOf(cat.id).map((c) => (
              <MobileBlock key={c.id} c={c} v={values[c.id]} {...props} />
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
