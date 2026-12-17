import type { ProfileFields } from '../lib/backend'
import type { Role } from '../lib/types'
import { useI18n } from '../i18n'

export const emptyProfileFields: ProfileFields = { full_name: '', team_name: '', team_number: '', city_region: '', role: 'participant' }

export function ProfileFieldsForm({ value, onChange }: { value: ProfileFields; onChange: (v: ProfileFields) => void }) {
  const { t } = useI18n()
  const set = (k: keyof ProfileFields) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value })
  const roles: Role[] = ['participant', 'coach', 'judge']
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label" htmlFor="full_name">{t.auth.fullName}</label>
        <input id="full_name" className="field" required autoComplete="name" value={value.full_name} onChange={set('full_name')} />
      </div>
      <div>
        <label className="label" htmlFor="team_name">{t.auth.teamName}</label>
        <input id="team_name" className="field" required value={value.team_name} onChange={set('team_name')} placeholder="ZHEZGUYS" />
      </div>
      <div>
        <label className="label" htmlFor="team_number">
          {t.auth.teamNumber} <span className="font-normal text-muted">({t.auth.optional})</span>
        </label>
        <input id="team_number" className="field num" inputMode="numeric" value={value.team_number ?? ''} onChange={set('team_number')} />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="city_region">{t.auth.city}</label>
        <input id="city_region" className="field" required value={value.city_region} onChange={set('city_region')} placeholder={t.auth.cityPlaceholder} />
      </div>
      <fieldset className="sm:col-span-2">
        <legend className="label">{t.auth.role}</legend>
        <div className="grid grid-cols-3 gap-2">
          {roles.map((r) => (
            <label key={r} className={`cursor-pointer rounded-md border px-3 py-2.5 text-center text-[15px] font-medium ${value.role === r ? 'border-royal bg-royal text-white dark:border-l3 dark:bg-l3 dark:text-ink' : 'border-line hover:bg-surface'}`}>
              <input type="radio" name="role" value={r} checked={value.role === r} onChange={set('role')} className="sr-only" />
              {t.auth.roles[r]}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
