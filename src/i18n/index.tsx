import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Lang } from '../lib/types'
import { en, type Dict } from './en'
import { ru } from './ru'
import { kk } from './kk'

const DICTS: Record<Lang, Dict> = { en, ru, kk }
export const LANGS: Lang[] = ['kk', 'ru', 'en']

interface I18nValue {
  lang: Lang
  setLang: (l: Lang) => void
  t: Dict
  /** Pick a string from a {en, ru, kk} record */
  pick: (r: Record<Lang, string>) => string
}

const I18nContext = createContext<I18nValue | null>(null)

function initialLang(): Lang {
  const saved = localStorage.getItem('zg-lang') as Lang | null
  if (saved && saved in DICTS) return saved
  const nav = navigator.language.toLowerCase()
  if (nav.startsWith('kk')) return 'kk'
  if (nav.startsWith('en')) return 'en'
  return 'ru'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang)
  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    localStorage.setItem('zg-lang', l)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang === 'kk' ? 'kk' : lang
  }, [lang])
  const value = useMemo<I18nValue>(
    () => ({ lang, setLang, t: DICTS[lang], pick: (r) => r[lang] ?? r.en }),
    [lang, setLang],
  )
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const v = useContext(I18nContext)
  if (!v) throw new Error('useI18n outside provider')
  return v
}

export function fmt(s: string, vars: Record<string, string | number>) {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
}
