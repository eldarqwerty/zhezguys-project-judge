import { useI18n } from '../i18n'
import { INSTAGRAM_URL, Page } from '../components/Layout'

export function PrivacyPage() {
  const { t } = useI18n()
  const P = t.privacy
  return (
    <Page className="max-w-3xl">
      <h1 className="display text-[44px] sm:text-[52px]">{P.title}</h1>
      <p className="mt-3 max-w-[64ch] text-[17px] text-muted">{P.intro}</p>
      <div className="mt-10 space-y-7">
        {P.sections.map((s) => (
          <section key={s.h} className="border-t border-line pt-5">
            <h2 className="text-[19px] font-bold">{s.h}</h2>
            <p className="mt-1.5 max-w-[68ch] leading-relaxed">
              {s.p.includes('@first.zhezguys') ? (
                <>
                  {s.p.split('@first.zhezguys')[0]}
                  <a href={INSTAGRAM_URL} target="_blank" rel="noopener" className="font-semibold text-royal underline dark:text-l3">@first.zhezguys</a>
                  {s.p.split('@first.zhezguys')[1]}
                </>
              ) : (
                s.p
              )}
            </p>
          </section>
        ))}
      </div>
    </Page>
  )
}
