import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useAuth } from '../context/auth'
import { backend, type ProfileFields } from '../lib/backend'
import { Page } from '../components/Layout'
import { Logo } from '../components/Logo'
import { ProfileFieldsForm, emptyProfileFields } from '../components/ProfileFieldsForm'
import { ConsentCheckbox } from '../components/Consent'

export function AuthPage() {
  const { t } = useI18n()
  const { profile, refresh } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/evaluate'
  const [tab, setTab] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fields, setFields] = useState<ProfileFields>(emptyProfileFields)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [consent, setConsent] = useState(false)

  if (profile) return <Navigate to={from} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (tab === 'up' && !consent) return setError(t.auth.consentRequired)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (tab === 'in') {
        await backend.signIn(email.trim(), password)
      } else {
        const needsConfirm = await backend.signUp(email.trim(), password, {
          ...fields,
          team_number: fields.team_number?.trim() || null,
        })
        if (needsConfirm) {
          setNotice(t.auth.checkEmail)
          setTab('in')
          return
        }
      }
      await refresh()
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page className="max-w-xl">
      <div className="flex items-center gap-4">
        <Logo size={56} />
        <p className="text-muted">{t.auth.why}</p>
      </div>

      <div className="mt-8 grid grid-cols-2 border-b border-line" role="tablist">
        {(['in', 'up'] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => { setTab(k); setError('') }}
            className={`-mb-px border-b-[3px] py-3 text-[17px] font-semibold ${tab === k ? 'border-royal text-fg dark:border-l3' : 'border-transparent text-muted hover:text-fg'}`}
          >
            {k === 'in' ? t.auth.signInTab : t.auth.signUpTab}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {notice && <p className="rounded-md border border-glow/50 bg-glow/10 px-3 py-2.5 text-[15px]">{notice}</p>}
        <div>
          <label className="label" htmlFor="email">{t.auth.email}</label>
          <input id="email" type="email" className="field" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">{t.auth.password}</label>
          <input id="password" type="password" className="field" required minLength={8} autoComplete={tab === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          {tab === 'up' && <p className="hint mt-1">{t.auth.passwordHint}</p>}
        </div>
        {tab === 'up' && <ProfileFieldsForm value={fields} onChange={setFields} />}
        {tab === 'up' && <ConsentCheckbox checked={consent} onChange={setConsent} />}
        {error && <p className="rounded-md border border-signal/40 bg-signal/10 px-3 py-2.5 text-[15px] text-signal" role="alert">{error}</p>}
        <button type="submit" disabled={busy} className="btn-primary w-full py-3 text-[16px]">
          {busy ? t.common.loading : tab === 'in' ? t.auth.submitSignIn : t.auth.submitSignUp}
        </button>
        {backend.googleEnabled && (
          <>
            <div className="flex items-center gap-3 text-sm text-muted">
              <span className="h-px flex-1 bg-line" />{t.auth.or}<span className="h-px flex-1 bg-line" />
            </div>
            <button type="button" onClick={() => backend.signInWithGoogle().catch((e) => setError(e.message))} className="btn-ghost w-full py-3">
              {t.auth.google}
            </button>
          </>
        )}
      </form>
    </Page>
  )
}
