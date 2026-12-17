// Demo backend: used only when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set.
// Everything lives in localStorage, and "evaluation" returns a clearly marked sample report.
import type { Backend, ProfileFields } from './backend'
import type { AiFeedback, Evaluation, Profile, RubricScores } from './types'
import { totals } from './rubric'

const K = { profile: 'zg-demo-profile', evals: 'zg-demo-evals', files: 'zg-demo-files' }
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const read = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v))
const blobUrls = new Map<string, string>()

const SAMPLE_SCORES: RubricScores = {
  identify_problem: { score: 3, justification: 'Проблема названа конкретно: рост минерализации и цветение воды в Кенгирском водохранилище летом, с указанием участков у городского пляжа.' },
  identify_research: { score: 2, justification: 'Есть данные Казгидромета и одна беседа с сотрудником водоканала. Не хватает собственных замеров и научных источников о цианобактериях.' },
  design_plan: { score: 2, justification: 'План описан по месяцам, но без контрольных точек и распределения ответственности по этапам.' },
  design_team: { score: 3, justification: 'Видно, кто собирал корпус, кто писал код и кто вёл интервью; роли подтверждены фото из тетради.' },
  create_innovation: { score: 2, justification: 'Сказано, что буй «дешевле аналогов», но нет сравнения с существующими решениями и цифр стоимости.' },
  create_model: { score: 3, justification: 'На фото работающий прототип буя с датчиками TDS и мутности, есть схема подключения.' },
  iterate_sharing: { score: 3, justification: 'Решение показали учителю биологии, сотруднику водоканала и родителям на школьной выставке.' },
  iterate_improvements: { score: 2, justification: 'Упомянута замена корпуса после отзыва, но не описано, что именно изменилось и как это проверили.' },
  communicate_impact: { score: 3, justification: 'Понятно, кому поможет буй: водоканалу и жителям, которые купаются летом.' },
  communicate_pride: { score: 4, justification: 'Команда показывает видео испытаний на воде и рассказывает о процессе с явной увлечённостью.', exceeds_comment: 'Команда сама организовала выезд на водохранилище и сняла испытание буя в реальных условиях.' },
}

const SAMPLE_FEEDBACK: AiFeedback = {
  demo: true,
  summary: 'Сильная локальная экологическая проблема и рабочий прототип. Главный пробел — доказательства: собственные замеры, сравнение с аналогами и чёткая история доработок.',
  theme: { match: 'aligned', explanation: 'Качество воды и цветение водоёма напрямую относятся к теме BIOGLOW: живые организмы, вода, экосистема.', how_to_deepen: 'Свяжите показания датчиков с биологией: какие водоросли и при какой температуре начинают цвести.' },
  disqualification_risk: '',
  local_impact: { is_local: true, explanation: 'Кенгирское водохранилище — главный водоём Жезказгана, команда может проводить замеры на месте.' },
  stage: { mvp_bonus: false, prototype_validated: true, explanation: 'Прототип собран и опущен в воду, но длительных испытаний с записью данных нет, поэтому это пока прототип, а не MVP.' },
  effectiveness: { score: 6, explanation: 'Датчики TDS и мутности показывают проблему, но не измеряют цианобактерии напрямую.', bottlenecks: ['Нет датчика хлорофилла или фикоцианина', 'Питание от батареи хватит на 2–3 дня', 'Нет калибровки по лабораторным пробам'] },
  scalability: { score: 7, explanation: 'Водоканал проявил интерес. При цене до 40 000 ₸ за буй сеть из 5–10 буёв реальна для города.' },
  strengths: ['Конкретная проблема родного города', 'Рабочий прототип, испытанный на воде', 'Видно вклад каждого участника'],
  risks: ['Без калибровки показания нельзя сравнить с нормативами', 'Не доказано, что решение дешевле существующих станций мониторинга'],
  improvements: [
    { category: 'identify', advice: 'Сделайте 10+ своих замеров в трёх точках водохранилища и сравните их с данными Казгидромета.' },
    { category: 'create', advice: 'Добавьте таблицу сравнения с 2–3 существующими решениями: цена, точность, автономность.' },
    { category: 'iterate', advice: 'Оформите доработки в формате «было → отзыв → стало → результат проверки».' },
  ],
  top3_to_exceeds: [
    'Откалибровать датчики по лабораторной пробе водоканала и показать погрешность',
    'Провести недельное испытание буя с записью данных и графиком',
    'Получить письменный отзыв эколога или сотрудника водоканала',
  ],
  model: 'sample',
}

export const demoBackend: Backend = {
  mode: 'demo',
  googleEnabled: false,

  async getProfile() {
    return read<Profile | null>(K.profile, null)
  },
  onAuthChange(cb) {
    listeners.add(cb)
    return () => listeners.delete(cb)
  },
  async signIn(email) {
    const existing = read<Profile | null>(K.profile, null)
    write(K.profile, existing ?? {
      id: 'demo-user', email, full_name: 'Demo', team_name: 'ZHEZGUYS', team_number: null,
      city_region: 'Жезказган, Улытау', role: 'participant', is_admin: true, created_at: new Date().toISOString(),
    })
    emit()
  },
  async signUp(email, _password, fields: ProfileFields) {
    write(K.profile, { id: 'demo-user', email, ...fields, is_admin: true, created_at: new Date().toISOString() })
    emit()
    return false
  },
  async signInWithGoogle() {
    throw new Error('Google sign-in needs Supabase')
  },
  async signOut() {
    localStorage.removeItem(K.profile)
    emit()
  },
  async updateProfile(fields) {
    const p = read<Profile | null>(K.profile, null)
    if (p) write(K.profile, { ...p, ...fields })
    emit()
  },
  async uploadFile(file, kind) {
    const path = `demo/${crypto.randomUUID()}-${file.name}`
    blobUrls.set(path, URL.createObjectURL(file))
    return { path, name: file.name, type: file.type, size: file.size, kind }
  },
  async evaluate(req) {
    await new Promise((r) => setTimeout(r, 1800))
    const p = read<Profile | null>(K.profile, null)
    const t = totals(SAMPLE_SCORES)
    const ev: Evaluation = {
      id: crypto.randomUUID(),
      user_id: p?.id ?? 'demo-user',
      team_name: p?.team_name ?? 'ZHEZGUYS',
      team_number: p?.team_number ?? null,
      project_title: req.project_title,
      project_stage: req.project_stage,
      theme_match: 'aligned',
      is_local_impact: true,
      input_text: Object.values(req.sections).join('\n\n'),
      file_urls: req.files,
      rubric_scores: SAMPLE_SCORES,
      total_score: t.total,
      core_values_score: t.coreValues,
      effectiveness_score: SAMPLE_FEEDBACK.effectiveness.score,
      scalability_score: SAMPLE_FEEDBACK.scalability.score,
      ai_feedback: { ...SAMPLE_FEEDBACK, language: req.language },
      created_at: new Date().toISOString(),
    }
    write(K.evals, [ev, ...read<Evaluation[]>(K.evals, [])])
    return ev
  },
  async listMyEvaluations() {
    return read<Evaluation[]>(K.evals, [])
  },
  async getEvaluation(id) {
    return read<Evaluation[]>(K.evals, []).find((e) => e.id === id) ?? null
  },
  async fileUrl(path) {
    return blobUrls.get(path) ?? ''
  },
  async adminProfiles() {
    const p = read<Profile | null>(K.profile, null)
    return p ? [{ ...p, evaluations_count: read<Evaluation[]>(K.evals, []).length }] : []
  },
  async adminEvaluations() {
    return read<Evaluation[]>(K.evals, [])
  },
}
