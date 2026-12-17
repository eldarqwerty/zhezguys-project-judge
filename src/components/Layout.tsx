import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, Moon, Sun, UserRound, X } from 'lucide-react'
import { LANGS, useI18n } from '../i18n'
import { useTheme } from '../context/theme'
import { useAuth } from '../context/auth'
import { backend } from '../lib/backend'
import { REQUESTS_CHANGED } from '../lib/events'
import { Logo } from './Logo'

export const ROBOT_GAME_URL = 'https://aminowm.github.io/Zhezguys.LQR/'

function LangSwitch() {
  const { lang, setLang } = useI18n()
  const label = { kk: 'KZ', ru: 'RU', en: 'EN' } as const
  return (
    <div className="flex rounded-md border border-white/30 p-0.5" role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`min-w-9 rounded-[5px] px-2 py-1 text-xs font-bold transition-colors ${
            lang === l ? 'bg-white text-royal' : 'text-white/80 hover:text-white'
          }`}
        >
          {label[l]}
        </button>
      ))}
    </div>
  )
}

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const { t } = useI18n()
  const label = theme === 'dark' ? t.nav.themeLight : t.nav.themeDark
  return (
    <button
      onClick={toggle}
      className="grid size-9 place-items-center rounded-md text-white/85 hover:bg-white/10 hover:text-white"
      aria-label={label}
      title={label}
    >
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  )
}

function Header() {
  const { t } = useI18n()
  const { profile } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(0)
  useEffect(() => setOpen(false), [location.pathname])

  // Number of access requests waiting for this team's answer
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

  const links: { to: string; label: string; badge?: number }[] = [
    { to: '/evaluate', label: t.nav.evaluate },
    ...(profile
      ? [
          { to: '/library', label: t.library.nav },
          { to: '/forum', label: t.forum.nav },
          { to: '/requests', label: t.library.requestsNav, badge: pending },
          { to: '/my', label: t.nav.my },
        ]
      : []),
    { to: '/judge', label: t.nav.judge },
    // Only accounts with is_admin = true see this; the data behind it is also locked by the database.
    ...(profile?.is_admin ? [{ to: '/admin', label: t.nav.admin }] : []),
  ]

  const Badge = ({ n }: { n?: number }) =>
    n ? <span className="num ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-signal px-1.5 text-[12px] font-bold leading-5 text-white">{n}</span> : null

  const signOut = async () => {
    await backend.signOut()
    navigate('/')
  }

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `relative py-3 text-[15px] font-medium transition-colors ${
      isActive ? 'text-white after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-white' : 'text-white/75 hover:text-white'
    }`

  return (
    <header className="no-print bg-band text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-3 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-3">
          <Logo size={52} className="ring-1 ring-white/25" />
          <span className="min-w-0">
            <span className="display block text-[20px] leading-[1.05] sm:text-[26px]">{t.app.title}</span>
            <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold leading-none">
              <span className="rounded-sm bg-glow px-1.5 py-1 text-ink">{t.app.season}</span>
              <span className="rounded-sm border border-white/40 px-1.5 py-[3px] text-white/90">{t.app.by}</span>
            </span>
          </span>
        </Link>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <LangSwitch />
          <ThemeToggle />
        </div>
        <button
          className="ml-auto grid size-10 place-items-center rounded-md hover:bg-white/10 md:hidden"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={t.nav.menu}
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* Desktop navigation */}
      <nav className="mx-auto mt-2 hidden max-w-6xl items-center gap-5 px-6 md:flex">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} className={linkCls}>
            {l.label}
            <Badge n={l.badge} />
          </NavLink>
        ))}
        <a href={ROBOT_GAME_URL} target="_blank" rel="noopener" className="py-3 text-[15px] font-medium text-white/75 hover:text-white">
          {t.nav.robotGame}
        </a>
        <div className="ml-auto flex items-center gap-1">
          {profile ? (
            <>
              <NavLink to="/profile" className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-white/85 hover:bg-white/10">
                <UserRound size={16} />
                <span className="max-w-40 truncate">{profile.team_name || profile.email}</span>
              </NavLink>
              <button onClick={signOut} className="grid size-9 place-items-center rounded-md text-white/75 hover:bg-white/10 hover:text-white" title={t.nav.signOut} aria-label={t.nav.signOut}>
                <LogOut size={17} />
              </button>
            </>
          ) : (
            <NavLink to="/auth" className="rounded-md bg-white px-3 py-1.5 text-sm font-semibold text-royal hover:bg-white/90">
              {t.nav.signIn}
            </NavLink>
          )}
        </div>
      </nav>

      {/* Mobile navigation */}
      {open && (
        <nav className="border-t border-white/15 px-4 pb-4 md:hidden">
          <div className="flex flex-col">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => `border-b border-white/10 py-3 text-base ${isActive ? 'font-semibold text-white' : 'text-white/80'}`}>
                {l.label}
                <Badge n={l.badge} />
              </NavLink>
            ))}
            <a href={ROBOT_GAME_URL} target="_blank" rel="noopener" className="border-b border-white/10 py-3 text-base text-white/80">
              {t.nav.robotGame}
            </a>
            {profile ? (
              <>
                <NavLink to="/profile" className="border-b border-white/10 py-3 text-base text-white/80">
                  {t.nav.profile}: {profile.team_name || profile.email}
                </NavLink>
                <button onClick={signOut} className="py-3 text-left text-base text-white/80">
                  {t.nav.signOut}
                </button>
              </>
            ) : (
              <NavLink to="/auth" className="py-3 text-base font-semibold text-white">
                {t.nav.signIn}
              </NavLink>
            )}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <LangSwitch />
            <ThemeToggle />
          </div>
        </nav>
      )}
      <div className="h-2 md:h-0" />
    </header>
  )
}

function Footer() {
  const { t } = useI18n()
  return (
    <footer className="no-print mt-20 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
        <Logo size={40} />
        <p className="text-sm text-muted">{t.app.footer}</p>
        <a href={ROBOT_GAME_URL} target="_blank" rel="noopener" className="text-sm font-semibold text-royal hover:underline sm:ml-auto dark:text-l3">
          {t.nav.robotGame}
        </a>
      </div>
    </footer>
  )
}

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useI18n()
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      {backend.mode === 'demo' && (
        <div className="no-print border-b border-amber-300/60 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          {t.app.demo}
        </div>
      )}
      <main className="flex-1">{children}</main>
      <Footer />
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
