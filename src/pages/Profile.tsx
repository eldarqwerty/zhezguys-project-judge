import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useI18n } from '../i18n'
import { profileComplete, useAuth } from '../context/auth'
import { backend, type ProfileFields } from '../lib/backend'
import { Page } from '../components/Layout'
import { ProfileFieldsForm, emptyProfileFields } from '../components/ProfileFieldsForm'

export function ProfilePage() {
  const { t } = useI18n()
  const { profile, refresh } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [fields, setFields] = useState<ProfileFields>(emptyProfileFields)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const incomplete = !profileComplete(profile)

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
    setBusy(true)
    setMsg(null)
    try {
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
      <form onSubmit={save} className="mt-8 space-y-5">
        <ProfileFieldsForm value={fields} onChange={setFields} />
        {msg && <p className={`text-[15px] ${msg.ok ? 'text-glow' : 'text-signal'}`} role="status">{msg.text}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? t.common.loading : t.profile.save}</button>
      </form>
    </Page>
  )
}
