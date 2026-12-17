import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import { Page } from '../components/Layout'
import { RubricSheet, type SheetValues } from '../components/RubricSheet'
import { CoreValuesMark } from '../components/CoreValuesMark'

const SAMPLE: Record<'en' | 'ru' | 'kk', SheetValues> = {
  en: {
    identify_problem: { score: 3, justification: 'Summer algal bloom at the Kengir reservoir beach, with the affected areas named.' },
    identify_research: { score: 4, exceeds_comment: '14 water samples of their own, checked against a lab at the local water utility.', justification: 'Own measurements plus Kazhydromet data and two expert interviews.' },
  },
  ru: {
    identify_problem: { score: 3, justification: 'Летнее цветение воды у пляжа Кенгирского водохранилища, участки названы.' },
    identify_research: { score: 4, exceeds_comment: '14 собственных проб воды, сверенных с лабораторией водоканала.', justification: 'Свои замеры, данные Казгидромета и два интервью с экспертами.' },
  },
  kk: {
    identify_problem: { score: 3, justification: 'Кеңгір су қоймасы жағажайындағы жазғы гүлдену, учаскелер аталған.' },
    identify_research: { score: 4, exceeds_comment: 'Су арнасы зертханасымен салыстырылған 14 өз сынамасы.', justification: 'Өз өлшемдері, Қазгидромет деректері және екі сарапшымен сұхбат.' },
  },
}

export function HomePage() {
  const { t, lang, pick } = useI18n()
  return (
    <>
      <Page className="pb-6 sm:pb-8">
        <h1 className="display max-w-[16ch] text-[46px] text-royal sm:text-[72px] lg:text-[84px] dark:text-white">{t.home.h1}</h1>
        <div className="mt-6 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <p className="max-w-[62ch] text-[17px] leading-relaxed text-muted sm:text-lg">{t.home.lead}</p>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link to="/evaluate" className="btn-primary px-5 py-3 text-[16px]">{t.home.ctaEvaluate}</Link>
            <Link to="/judge" className="btn-ghost px-5 py-3 text-[16px]">{t.home.ctaJudge}</Link>
          </div>
        </div>

        <figure className="mt-12">
          <RubricSheet values={SAMPLE[lang]} only={['identify']} showJustification whyLabel={pick({ en: 'Why', ru: 'Почему', kk: 'Неге' })} />
          <figcaption className="mt-3 flex items-start gap-2 text-sm text-muted">
            <CoreValuesMark size={18} className="mt-px text-rubric dark:text-l3" />
            <span>{t.home.sampleCaption} {t.result.coreValuesNote}</span>
          </figcaption>
        </figure>
      </Page>

      <Page className="py-6 sm:py-8">
        <h2 className="display text-[34px] sm:text-[40px]">{t.home.rulesTitle}</h2>
        <div className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {t.home.rules.map((r, i) => (
            <div key={r.t} className={`border-t-[3px] pt-4 ${i === 0 ? 'border-glow' : i === 3 ? 'border-signal' : 'border-royal dark:border-l3'}`}>
              <h3 className="text-[19px] font-bold">{r.t}</h3>
              <p className="mt-1.5 max-w-[56ch] text-muted">{r.d}</p>
            </div>
          ))}
        </div>
      </Page>

      <Page className="pt-6">
        <div className="flex flex-col gap-5 rounded-lg bg-surface p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="display num shrink-0 text-[56px] leading-none text-royal dark:text-l3">5:00<span className="text-muted">+</span>5:00</div>
          <div className="flex-1">
            <h2 className="text-[20px] font-bold">{t.home.judgeTitle}</h2>
            <p className="mt-1 max-w-[60ch] text-muted">{t.home.judgeText}</p>
          </div>
          <Link to="/judge" className="btn-ghost shrink-0 bg-bg">{t.home.ctaJudge}</Link>
        </div>
      </Page>
    </>
  )
}
