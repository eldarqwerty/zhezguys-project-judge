import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useI18n } from '../i18n'
import { profileComplete, useAuth } from '../context/auth'
import { backend, type ProfileFields } from '../lib/backend'
import { Page } from '../components/Layout'
import { ProfileFieldsForm, emptyProfileFields } from '../components/ProfileFieldsForm'
import { ConsentCheckbox } from '../components/Consent'
import { AvatarEditor } from '../components/AvatarEditor'
import { Trash2 } from 'lucide-react'

export function ProfilePage() {
  const { t } = useI18n()
  const { profile, refresh } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [fields, setFields] = useState<ProfileFields>(emptyProfileFields)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const incomplete = !profileComplete(profile)
  const [consent, setConsent] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (profile) {
      setFields({
        full_name: profile.full_name ?? '',
        team_name: profile.team_name ?? '',
        team_number: profile.team_number ?? '',
        city_region: profile.city_region ?? '',
        role: profile.role ?? 'participant',
      })
    }
  }, [profile])

  const save = async (e: FormEvent) => {
    e.preventDefault()
    // First-time profiles (e.g. after Google sign-in) have not agreed to the policy yet.
    if (incomplete && !consent) return setMsg({ ok: false, text: t.auth.consentRequired })
    setBusy(true)
    setMsg(null)
    try {
      if (incomplete) await backend.recordConsent()
      await backend.updateProfile({ ...fields, team_number: fields.team_number?.trim() || null })
      await refresh()
      if (from) navigate(from, { replace: true })
      else setMsg({ ok: true, text: t.profile.saved })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page className="max-w-xl">
      <h1 className="display text-[40px]">{incomplete ? t.profile.completeTitle : t.profile.title}</h1>
      <p className="mt-2 text-muted">{incomplete ? t.profile.completeText : profile?.email}</p>
      {profile && !incomplete && (
        <div className="mt-8 border-b border-line pb-8">
          <AvatarEditor path={profile.avatar_path} name={profile.team_name || profile.email} onChanged={refresh} />
        </div>
      )}
      <form onSubmit={save} className="mt-8 space-y-5">
        <ProfileFieldsForm value={fields} onChange={setFields} />
        {incomplete && <ConsentCheckbox checked={consent} onChange={setConsent} />}
        {msg && <p className={`text-[15px] ${msg.ok ? 'text-glow' : 'text-signal'}`} role="status">{msg.text}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? t.common.loading : t.profile.save}</button>
      </form>

      {!incomplete && (
        <section className="mt-16 border-t border-line pt-6">
          <h2 className="text-[19px] font-bold">{t.profile.deleteTitle}</h2>
          <p className="mt-1.5 max-w-[60ch] text-muted">{t.profile.deleteText}</p>
          <button
            type="button"
            disabled={deleting}
            onClick={async () => {
              if (!confirm(t.profile.deleteConfirm)) return
              setDeleting(true)
              try {
                await backend.deleteAccount()
                await refresh()
                navigate('/', { replace: true })
              } catch (err) {
                setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) })
                setDeleting(false)
              }
            }}
            className="btn-ghost mt-4 border-signal/50 text-signal hover:bg-signal/10"
          >
            <Trash2 size={17} />{deleting ? t.common.loading : t.profile.deleteButton}
          </button>
        </section>
      )}
    </Page>
  )
}
