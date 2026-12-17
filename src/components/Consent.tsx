import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'

/** Required consent to the privacy policy, with a link that opens the policy in a new tab. */
export function ConsentCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useI18n()
  const [before, after] = t.auth.consent.split('{link}')
  return (
    <div className="space-y-1.5">
      <label className="flex cursor-pointer items-start gap-3 text-[15px]">
        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-royal" checked={checked} onChange={(e) => onChange(e.target.checked)} required />
        <span>
          {before}
          <Link to="/privacy" target="_blank" className="font-semibold text-royal underline dark:text-l3">{t.auth.consentLink}</Link>
          {after}
        </span>
      </label>
      <p className="hint pl-7">{t.auth.minorNote}</p>
    </div>
  )
}
