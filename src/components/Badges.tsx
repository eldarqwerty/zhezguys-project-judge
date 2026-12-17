import { CircleAlert, CircleCheck, CircleX, Globe2, Rocket, Wrench } from 'lucide-react'
import type { ThemeMatch } from '../lib/types'
import { useI18n } from '../i18n'

const base = 'inline-flex whitespace-nowrap items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[14px] font-semibold leading-none'

export function ThemeBadge({ match }: { match: ThemeMatch }) {
  const { t } = useI18n()
  if (match === 'aligned')
    return (
      <span className={`${base} border-glow/60 bg-glow/12 text-emerald-800 dark:text-emerald-300`}>
        <CircleCheck size={16} /> {t.result.theme.aligned}
      </span>
    )
  if (match === 'partial')
    return (
      <span className={`${base} border-amber-400/70 bg-amber-100/70 text-amber-900 dark:bg-amber-400/10 dark:text-amber-200`}>
        <CircleAlert size={16} /> {t.result.theme.partial}
      </span>
    )
  return (
    <span className={`${base} border-signal/60 bg-signal/10 text-signal`}>
      <CircleX size={16} /> {t.result.theme.off_topic}
    </span>
  )
}

export function LocalBadge() {
  const { t } = useI18n()
  return (
    <span className={`${base} border-glow bg-glow text-ink`}>
      <Globe2 size={16} /> {t.result.local}
    </span>
  )
}

export function StageBadge({ mvp }: { mvp: boolean }) {
  const { t } = useI18n()
  return mvp ? (
    <span className={`${base} border-royal bg-royal text-white dark:border-l3 dark:bg-l3 dark:text-ink`}>
      <Rocket size={16} /> {t.result.mvp}
    </span>
  ) : (
    <span className={`${base} border-royal/50 text-royal dark:border-l3/60 dark:text-l3`}>
      <Wrench size={16} /> {t.result.prototype}
    </span>
  )
}
