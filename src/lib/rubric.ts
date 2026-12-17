import type { CategoryId, CriterionId, Lang, Level, RubricScores } from './types'

type L10n = Record<Lang, string>

export interface CriterionDef {
  id: CriterionId
  category: CategoryId
  coreValues: boolean
  /** Short label, used in mobile cards and reports */
  label: L10n
  /** Official level descriptors for levels 1–3. Level 4 is "Exceeds" + comment. */
  levels: [L10n, L10n, L10n]
}

export interface CategoryDef {
  id: CategoryId
  name: string // official FLL name, never translated
  description: L10n
}

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'identify',
    name: 'IDENTIFY',
    description: {
      en: 'Team had a clearly defined problem that was well researched.',
      ru: 'Команда чётко определила проблему и хорошо её исследовала.',
      kk: 'Команда мәселені нақты анықтап, оны жан-жақты зерттеді.',
    },
  },
  {
    id: 'design',
    name: 'DESIGN',
    description: {
      en: 'Team worked together while creating a project plan and developing their ideas.',
      ru: 'Команда работала вместе, составляя план проекта и развивая свои идеи.',
      kk: 'Команда жоба жоспарын құрып, идеяларын дамыту кезінде бірге жұмыс істеді.',
    },
  },
  {
    id: 'create',
    name: 'CREATE',
    description: {
      en: 'Team developed an original idea or built on an existing one with a prototype model/drawing to represent their solution.',
      ru: 'Команда придумала оригинальную идею или развила существующую и представила решение в виде прототипа, модели или чертежа.',
      kk: 'Команда бірегей идея ұсынды немесе барын дамытып, шешімін прототип, модель не сызба арқылы көрсетті.',
    },
  },
  {
    id: 'iterate',
    name: 'ITERATE',
    description: {
      en: 'Team shared their ideas with others, collected feedback, and included improvements to their solution.',
      ru: 'Команда делилась идеями с другими, собирала обратную связь и вносила улучшения в решение.',
      kk: 'Команда идеяларымен бөлісіп, кері байланыс жинады және шешімін жетілдірді.',
    },
  },
  {
    id: 'communicate',
    name: 'COMMUNICATE',
    description: {
      en: "Team shared an effective presentation of their solution, its impact on others, and celebrated their team's progress.",
      ru: 'Команда убедительно представила решение и его влияние на других и отметила свой прогресс.',
      kk: 'Команда шешімін және оның басқаларға әсерін тиімді таныстырып, өз жетістігін атап өтті.',
    },
  },
]

export const CRITERIA: CriterionDef[] = [
  {
    id: 'identify_problem',
    category: 'identify',
    coreValues: false,
    label: { en: 'Problem definition', ru: 'Определение проблемы', kk: 'Мәселенің анықтамасы' },
    levels: [
      { en: 'Unclear definition of the problem', ru: 'Нечёткое определение проблемы', kk: 'Мәселенің анықтамасы түсініксіз' },
      { en: 'Partially clear definition of the problem', ru: 'Частично чёткое определение проблемы', kk: 'Мәселенің анықтамасы ішінара түсінікті' },
      { en: 'Clear definition of the problem', ru: 'Чёткое определение проблемы', kk: 'Мәселенің анықтамасы нақты' },
    ],
  },
  {
    id: 'identify_research',
    category: 'identify',
    coreValues: true,
    label: { en: 'Research', ru: 'Исследование', kk: 'Зерттеу' },
    levels: [
      { en: 'Minimal evidence of research', ru: 'Минимальные доказательства исследования', kk: 'Зерттеу дәлелдері аз' },
      { en: 'Partial evidence of research from one or more sources', ru: 'Частичные доказательства исследования из одного или нескольких источников', kk: 'Бір немесе бірнеше дереккөзге негізделген ішінара зерттеу' },
      { en: 'Clear, detailed research from a variety of sources', ru: 'Чёткое, подробное исследование из разных источников', kk: 'Әртүрлі дереккөздерге негізделген нақты әрі толық зерттеу' },
    ],
  },
  {
    id: 'design_plan',
    category: 'design',
    coreValues: false,
    label: { en: 'Project plan', ru: 'План проекта', kk: 'Жоба жоспары' },
    levels: [
      { en: 'Minimal evidence of an effective project plan', ru: 'Минимальные признаки эффективного плана проекта', kk: 'Тиімді жоба жоспарының дәлелі аз' },
      { en: 'Partial evidence of an effective project plan', ru: 'Частичные признаки эффективного плана проекта', kk: 'Тиімді жоба жоспарының ішінара дәлелі бар' },
      { en: 'Clear evidence of an effective project plan', ru: 'Явные признаки эффективного плана проекта', kk: 'Тиімді жоба жоспарының нақты дәлелі бар' },
    ],
  },
  {
    id: 'design_team',
    category: 'design',
    coreValues: true,
    label: { en: 'Whole team involved', ru: 'Участие всей команды', kk: 'Бүкіл команданың қатысуы' },
    levels: [
      { en: 'Minimal evidence that development process involved all team members', ru: 'Минимальные признаки того, что в разработке участвовали все члены команды', kk: 'Әзірлеуге барлық мүшелер қатысқанының дәлелі аз' },
      { en: 'Partial evidence that development process involved all team members', ru: 'Частичные признаки того, что в разработке участвовали все члены команды', kk: 'Әзірлеуге барлық мүшелер қатысқанының ішінара дәлелі бар' },
      { en: 'Clear evidence that development process involved all team members', ru: 'Явные признаки того, что в разработке участвовали все члены команды', kk: 'Әзірлеуге барлық мүшелер қатысқанының нақты дәлелі бар' },
    ],
  },
  {
    id: 'create_innovation',
    category: 'create',
    coreValues: true,
    label: { en: 'Innovation explained', ru: 'Инновационность решения', kk: 'Шешімнің жаңашылдығы' },
    levels: [
      { en: 'Minimal explanation of innovation in solution', ru: 'Минимальное объяснение инновационности решения', kk: 'Шешімнің жаңашылдығы аз түсіндірілген' },
      { en: 'Simple explanation of innovation in solution', ru: 'Простое объяснение инновационности решения', kk: 'Шешімнің жаңашылдығы қарапайым түсіндірілген' },
      { en: 'Detailed explanation of innovation in solution', ru: 'Подробное объяснение инновационности решения', kk: 'Шешімнің жаңашылдығы толық түсіндірілген' },
    ],
  },
  {
    id: 'create_model',
    category: 'create',
    coreValues: false,
    label: { en: 'Model / drawing / prototype', ru: 'Модель, чертёж, прототип', kk: 'Модель, сызба, прототип' },
    levels: [
      { en: 'Unclear model/drawing that represents the solution', ru: 'Нечёткая модель или чертёж решения', kk: 'Шешімді көрсететін модель не сызба түсініксіз' },
      { en: 'Simple model/drawing that represents the solution', ru: 'Простая модель или чертёж решения', kk: 'Шешімді көрсететін қарапайым модель не сызба' },
      { en: 'Detailed model/drawing that represents the solution', ru: 'Детальная модель или чертёж решения', kk: 'Шешімді көрсететін егжей-тегжейлі модель не сызба' },
    ],
  },
  {
    id: 'iterate_sharing',
    category: 'iterate',
    coreValues: false,
    label: { en: 'Shared with others', ru: 'Показали другим', kk: 'Басқалармен бөлісу' },
    levels: [
      { en: 'Minimal sharing of their solution with others', ru: 'Решение почти не показывали другим', kk: 'Шешімімен басқалармен аз бөліскен' },
      { en: 'Solution shared with at least one person/group', ru: 'Решение показали хотя бы одному человеку или группе', kk: 'Шешім кемінде бір адаммен не топпен бөлісілген' },
      { en: 'Solution shared with multiple people/groups', ru: 'Решение показали нескольким людям или группам', kk: 'Шешім бірнеше адаммен не топпен бөлісілген' },
    ],
  },
  {
    id: 'iterate_improvements',
    category: 'iterate',
    coreValues: false,
    label: { en: 'Improved from feedback', ru: 'Доработки по отзывам', kk: 'Кері байланыс бойынша жақсарту' },
    levels: [
      { en: 'Minimal evidence of improvements based on feedback', ru: 'Минимальные признаки доработок по обратной связи', kk: 'Кері байланыс бойынша жақсартудың дәлелі аз' },
      { en: 'Partial evidence of improvements based on feedback', ru: 'Частичные признаки доработок по обратной связи', kk: 'Кері байланыс бойынша жақсартудың ішінара дәлелі бар' },
      { en: 'Clear evidence of improvements based on feedback', ru: 'Явные признаки доработок по обратной связи', kk: 'Кері байланыс бойынша жақсартудың нақты дәлелі бар' },
    ],
  },
  {
    id: 'communicate_impact',
    category: 'communicate',
    coreValues: true,
    label: { en: 'Solution and impact explained', ru: 'Решение и его влияние', kk: 'Шешім және оның әсері' },
    levels: [
      { en: 'Unclear explanation of the solution and its potential impact on others', ru: 'Нечёткое объяснение решения и его возможного влияния на других', kk: 'Шешім мен оның басқаларға ықтимал әсері түсініксіз' },
      { en: 'Partially clear explanation of solution and its potential impact on others', ru: 'Частично понятное объяснение решения и его возможного влияния на других', kk: 'Шешім мен оның басқаларға ықтимал әсері ішінара түсінікті' },
      { en: 'Clear explanation of solution and its potential impact on others', ru: 'Понятное объяснение решения и его возможного влияния на других', kk: 'Шешім мен оның басқаларға ықтимал әсері нақты түсіндірілген' },
    ],
  },
  {
    id: 'communicate_pride',
    category: 'communicate',
    coreValues: true,
    label: { en: 'Pride and enthusiasm', ru: 'Гордость и увлечённость', kk: 'Мақтаныш пен ынта' },
    levels: [
      { en: 'Presentation shows minimal pride or enthusiasm for their work', ru: 'В презентации почти не видно гордости и увлечённости работой', kk: 'Презентацияда жұмысқа деген мақтаныш пен ынта аз байқалады' },
      { en: 'Presentation shows partial pride or enthusiasm for their work', ru: 'В презентации отчасти видны гордость и увлечённость работой', kk: 'Презентацияда мақтаныш пен ынта ішінара байқалады' },
      { en: 'Presentation clearly shows pride or enthusiasm for their work', ru: 'В презентации явно видны гордость и увлечённость работой', kk: 'Презентацияда мақтаныш пен ынта анық байқалады' },
    ],
  },
]

export const LEVEL_NAMES: Record<Level, L10n> = {
  1: { en: 'Beginning', ru: 'Начальный', kk: 'Бастапқы' },
  2: { en: 'Developing', ru: 'Развивающийся', kk: 'Дамушы' },
  3: { en: 'Accomplished', ru: 'Достигнутый', kk: 'Жеткен' },
  4: { en: 'Exceeds', ru: 'Превосходит', kk: 'Асып түседі' },
}

export const EXCEEDS_QUESTION: L10n = {
  en: 'How has the team exceeded?',
  ru: 'Чем команда превзошла уровень?',
  kk: 'Команда қай жерде деңгейден асып түсті?',
}

export const criteriaOf = (cat: CategoryId) => CRITERIA.filter((c) => c.category === cat)

export function totals(scores: Partial<Record<CriterionId, { score: Level } | undefined>>) {
  let total = 0
  let coreValues = 0
  const byCategory = {} as Record<CategoryId, number>
  for (const cat of CATEGORIES) byCategory[cat.id] = 0
  for (const c of CRITERIA) {
    const s = scores[c.id]?.score ?? 0
    total += s
    byCategory[c.category] += s
    if (c.coreValues) coreValues += s
  }
  return { total, coreValues, byCategory }
}

export function emptyScores(): RubricScores {
  const r = {} as RubricScores
  for (const c of CRITERIA) r[c.id] = { score: 1, justification: '' }
  return r
}
