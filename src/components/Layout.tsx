import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ClipboardCheck,
  Gauge,
  History,
  Inbox,
  LogOut,
  Menu,
  MessagesSquare,
  Moon,
  ShieldCheck,
  Sun,
  Timer,
  X,
} from 'lucide-react'
import { LANGS, useI18n } from '../i18n'
import { useTheme } from '../context/theme'
import { useAuth } from '../context/auth'
import { backend } from '../lib/backend'
import { REQUESTS_CHANGED } from '../lib/events'
import { Logo } from './Logo'
import { Avatar } from './Avatar'

export const ROBOT_GAME_URL = 'https://aminowm.github.io/Zhezguys.LQR2.0/'
export const INSTAGRAM_URL = 'https://www.instagram.com/first.zhezguys/'

/** Simple camera glyph (lucide no longer ships brand icons). */
function InstagramGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

function LangSwitch({ onBand = true }: { onBand?: boolean }) {
  const { lang, setLang } = useI18n()
  const label = { kk: 'KZ', ru: 'RU', en: 'EN' } as const
  return (
    <div className={`flex rounded-md border p-0.5 ${onBand ? 'border-white/30' : 'border-line'}`} role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`min-w-9 rounded-[5px] px-2 py-1 text-xs font-bold transition-colors ${
            lang === l
              ? onBand ? 'bg-white text-royal' : 'bg-royal text-white dark:bg-l3 dark:text-ink'
              : onBand ? 'text-white/80 hover:text-white' : 'text-muted hover:text-fg'
          }`}
        >
          {label[l]}
        </button>
      ))}
    </div>
  )
}

function ThemeToggle({ onBand = true }: { onBand?: boolean }) {
  const { theme, toggle } = useTheme()
  const { t } = useI18n()
  const label = theme === 'dark' ? t.nav.themeLight : t.nav.themeDark
  return (
    <button
      onClick={toggle}
      className={`grid size-9 place-items-center rounded-md ${onBand ? 'text-white/85 hover:bg-white/10 hover:text-white' : 'border border-line text-muted hover:text-fg'}`}
      aria-label={label}
      title={label}
    >
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}

/** Number of access requests waiting for this team's answer. */
function usePendingRequests() {
  const { profile } = useAuth()
  const location = useLocation()
  const [pending, setPending] = useState(0)
  useEffect(() => {
    if (!profile) return setPending(0)
    let alive = true
    const refresh = () =>
      backend.incomingRequests()
        .then((r) => alive && setPending(r.filter((x) => x.status === 'pending').length))
        .catch(() => {})
    refresh()
    const timer = setInterval(refresh, 60_000)
    window.addEventListener(REQUESTS_CHANGED, refresh)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener(REQUESTS_CHANGED, refresh)
    }
  }, [profile, location.pathname])
  return pending
}

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ size?: number; className?: string }>
  badge?: number
  external?: boolean
}

/** The grouped navigation, used both in the desktop sidebar and in the phone drawer. */
function SideNav({ inDrawer = false }: { inDrawer?: boolean }) {
  const { t } = useI18n()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const pending = usePendingRequests()

  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: t.nav.groupProject,
      items: [
        { to: '/evaluate', label: t.nav.evaluate, icon: ClipboardCheck },
        ...(profile ? [{ to: '/my', label: t.nav.my, icon: History }] : []),
      ],
    },
    ...(profile
      ? [{
          label: t.nav.groupCommunity,
          items: [
            { to: '/library', label: t.library.nav, icon: BookOpen },
            { to: '/forum', label: t.forum.nav, icon: MessagesSquare },
            { to: '/requests', label: t.library.requestsNav, icon: Inbox, badge: pending },
          ],
        }]
      : []),
    {
      label: t.nav.groupJudging,
      items: [
        { to: '/judge', label: t.nav.judge, icon: Timer },
        { to: ROBOT_GAME_URL, label: t.nav.robotGame, icon: Gauge, external: true },
      ],
    },
    // Only accounts with is_admin = true see this; the data behind it is also locked by the database.
    ...(profile?.is_admin ? [{ label: t.nav.groupAdmin, items: [{ to: '/admin', label: t.nav.admin, icon: ShieldCheck }] }] : []),
  ]

  const itemCls = (active: boolean) =>
    `flex items-center gap-3 rounded-md px-3 py-2 text-[15px] transition-colors ${
      active
        ? 'bg-l2/45 font-semibold text-royal dark:bg-l3/15 dark:text-white'
        : 'text-fg/80 hover:bg-surface hover:text-fg'
    }`

  const signOut = async () => {
    await backend.signOut()
    navigate('/')
  }

  return (
    <div className="flex flex-1 flex-col">
      <nav className="flex-1 space-y-6 px-3 py-5" aria-label={t.nav.menu}>
        {groups.map((g) => (
          <div key={g.label}>
            <p className="mb-1.5 px-3 text-[12px] font-semibold text-muted">{g.label}</p>
            <ul className="space-y-0.5">
              {g.items.map((it) => (
                <li key={it.to}>
                  {it.external ? (
                    <a href={it.to} target="_blank" rel="noopener" className={itemCls(false)}>
                      <it.icon size={18} className="shrink-0 opacity-80" />
                      <span className="flex-1">{it.label}</span>
                    </a>
                  ) : (
                    <NavLink to={it.to} className={({ isActive }) => itemCls(isActive)}>
                      <it.icon size={18} className="shrink-0 opacity-80" />
                      <span className="flex-1">{it.label}</span>
                      {!!it.badge && (
                        // key = count, so the badge pops once each time the number changes
                        <span key={it.badge} className="pop num grid min-w-5 place-items-center rounded-full bg-signal px-1.5 text-[12px] font-bold leading-5 text-white">{it.badge}</span>
                      )}
                    </NavLink>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="px-6 pb-4">
        <span className="inline-block rounded-sm bg-glow px-2 py-1 text-[12px] font-bold leading-none text-ink">{t.app.season}</span>
        <p className="mt-1.5 text-[12px] text-muted">FIRST LEGO League Challenge</p>
      </div>
      <div className="border-t border-line px-3 py-4">
        {inDrawer && (
          <div className="mb-4 flex items-center gap-2 px-3">
            <LangSwitch onBand={false} />
            <ThemeToggle onBand={false} />
          </div>
        )}
        {profile ? (
          <div className="flex items-center gap-1">
            <NavLink to="/profile" className={({ isActive }) => `${itemCls(isActive)} min-w-0 flex-1`}>
              <Avatar path={profile.avatar_path} name={profile.team_name || profile.email} size={30} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{profile.team_name || profile.email}</span>
                <span className="block truncate text-[12px] font-normal text-muted">{profile.email}</span>
              </span>
            </NavLink>
            <button onClick={signOut} className="grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-surface hover:text-signal" title={t.nav.signOut} aria-label={t.nav.signOut}>
              <LogOut size={18} />
            </button>
          </div>
        ) : (
          <Link to="/auth" className="btn-primary w-full">{t.nav.signIn}</Link>
        )}
      </div>
    </div>
  )
}

/** One calm row: logo, title with the author line beside it, language and theme. Stays on top while scrolling. */
function TopBar({ onMenu }: { onMenu: () => void }) {
  const { t } = useI18n()
  return (
    <header className="no-print sticky top-0 z-40 bg-band text-white">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
        <button className="-ml-1 grid size-10 shrink-0 place-items-center rounded-md hover:bg-white/10 lg:hidden" onClick={onMenu} aria-label={t.nav.menu}>
          <Menu size={22} />
        </button>
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <Logo size={40} className="ring-1 ring-white/25" />
          <span className="flex min-w-0 items-baseline gap-x-3">
            <span className="display truncate text-[19px] sm:text-[23px]">{t.app.title}</span>
            <span className="hidden whitespace-nowrap text-[14px] font-medium text-white/70 md:inline">{t.app.by}</span>
          </span>
        </Link>
        <div className="ml-auto hidden items-center gap-2 sm:flex">
          <LangSwitch />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}

function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, onClose])

  return (
    <div className={`no-print fixed inset-0 z-50 lg:hidden ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      <button
        tabIndex={open ? 0 : -1}
        aria-label={t.nav.close}
        onClick={onClose}
        className={`absolute inset-0 bg-ink/50 transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.nav.menu}
        className={`absolute inset-y-0 left-0 flex w-[84%] max-w-[300px] flex-col overflow-y-auto bg-bg shadow-xl transition-transform duration-200 ease-out ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Logo size={36} />
          <span className="display flex-1 text-[18px]">ZHEZGUYS</span>
          <button onClick={onClose} className="grid size-10 place-items-center rounded-md hover:bg-surface" aria-label={t.nav.close}>
            <X size={20} />
          </button>
        </div>
        {open && <SideNav inDrawer />}
      </div>
    </div>
  )
}

function Footer() {
  const { t } = useI18n()
  return (
    <footer className="no-print mt-20 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
        <Logo size={40} />
        <div className="min-w-0 max-w-[68ch]">
          <p className="text-[12px] leading-snug text-muted/80">{t.app.legal}</p>
          <p className="mt-1.5 text-[12px] text-muted/80">
            © 2026 ZHEZGUYS
            <Link to="/privacy" className="ml-3 underline underline-offset-2 hover:text-fg">{t.app.privacy}</Link>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 sm:ml-auto">
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener" aria-label={t.app.instagram}
            className="flex items-center gap-1.5 text-sm font-semibold text-royal hover:underline dark:text-l3">
            <InstagramGlyph size={17} />@first.zhezguys
          </a>
          <a href={ROBOT_GAME_URL} target="_blank" rel="noopener" className="text-sm font-semibold text-royal hover:underline dark:text-l3">
            {t.nav.robotGame}
          </a>
        </div>
      </div>
    </footer>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  const closeDrawer = useCallback(() => setDrawer(false), [])
  useEffect(() => setDrawer(false), [location.pathname])

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar onMenu={() => setDrawer(true)} />
      {backend.mode === 'demo' && (
        <div className="no-print border-b border-amber-300/60 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          {t.app.demo}
        </div>
      )}
      <div className="flex flex-1">
        <aside className="no-print hidden w-60 shrink-0 border-r border-line bg-bg lg:block">
          <div className="sticky top-16 flex h-[calc(100dvh-4rem)] flex-col overflow-y-auto">
            <SideNav />
          </div>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="flex-1">{children}</main>
          <Footer />
        </div>
      </div>
      <Drawer open={drawer} onClose={closeDrawer} />
    </div>
  )
}

export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10 ${className}`}>{children}</div>
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-16 text-muted" role="status">
      <span className="size-5 animate-spin rounded-full border-2 border-line border-t-royal" />
      {label}
    </div>
  )
}

/** Grey placeholder rows in the shape of a list, so the page does not jump when data arrives. */
export function SkeletonList({ rows = 4, label }: { rows?: number; label?: string }) {
  return (
    <ul className="mt-6 divide-y divide-line border-y border-line" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="py-5">
          <div className="h-3 w-28 animate-pulse rounded bg-line" />
          <div className="mt-3 h-5 animate-pulse rounded bg-line" style={{ width: `${70 - (i % 3) * 12}%` }} />
          <div className="mt-2.5 h-3 w-1/3 animate-pulse rounded bg-line" />
        </li>
      ))}
    </ul>
  )
}
