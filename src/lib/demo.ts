// Demo backend: used only when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set.
// Everything lives in localStorage, and "evaluation" returns a clearly marked sample report.
import type { Backend, ProfileFields } from './backend'
import type { AccessRequest, AiFeedback, Evaluation, ForumReply, ForumTopic, MediaFile, Profile, PubComment, Publication, RubricScores } from './types'
import { totals } from './rubric'

const K = { profile: 'zg-demo-profile', evals: 'zg-demo-evals', files: 'zg-demo-files', pubs: 'zg-demo-pubs', reqs: 'zg-demo-reqs', comments: 'zg-demo-comments', topics: 'zg-demo-topics', replies: 'zg-demo-replies' }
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


// Sample cards from made-up teams, so the Library is not empty in demo mode.
const demoPub = (n: number, team: string, city: string, title: string, pitch: string, stage: Publication['project_stage'], score: number | null): Publication => ({
  id: `demo-pub-${n}`, evaluation_id: `demo-eval-${n}`, owner_id: `demo-owner-${n}`, team_name: team, team_number: null,
  city_region: city, project_title: title, project_stage: stage, theme_match: 'aligned', is_local_impact: n !== 2,
  pitch, show_score: score !== null, total_score: score, share_files: false, is_hidden: false,
  created_at: new Date(Date.now() - n * 86400000).toISOString(),
})
const SEED_PUBS: Publication[] = [
  demoPub(1, 'Demo Team Saryarka', 'Караганда', 'Air Twig', 'Сеть дешёвых датчиков PM2.5 на школьных окнах и карта пыли для района.', 'prototype', 27),
  demoPub(2, 'Demo Team Aqbota', 'Алматы', 'Bee Corridor', 'Цветочные полосы вдоль дорог, чтобы дикие пчёлы могли перелетать между парками.', 'concept', null),
  demoPub(3, 'Demo Team Ertis', 'Павлодар', 'Fish Pass Lite', 'Лёгкий рыбоход из пластиковых модулей для малых плотин на притоках Иртыша.', 'mvp', 31),
]
const myId = () => read<Profile | null>(K.profile, null)?.id ?? 'demo-user'
const pubs = () => read<Publication[]>(K.pubs, SEED_PUBS)
const reqs = () => read<AccessRequest[]>(K.reqs, [])
const withPub = (r: AccessRequest): AccessRequest => {
  const p = pubs().find((x) => x.id === r.publication_id)
  return { ...r, publication: p ? { id: p.id, project_title: p.project_title, team_name: p.team_name, evaluation_id: p.evaluation_id } : null }
}

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600000).toISOString()
const SEED_TOPICS: ForumTopic[] = [
  {
    id: 'demo-topic-1', author_id: 'demo-owner-3', author_name: 'Dias', author_team: 'Demo Team Ertis', author_city: 'Павлодар',
    category: 'innovation', title: 'Как вы находили экспертов для интервью?',
    body: 'Мы писали в три экоорганизации, ответила одна. Может, есть контакты экологов в Казахстане, которые любят помогать школьникам?',
    attachments: [], accepted_reply_id: 'demo-reply-1', is_pinned: false, is_locked: false, is_hidden: false,
    reply_count: 1, last_activity_at: hoursAgo(5), created_at: hoursAgo(30),
  },
  {
    id: 'demo-topic-2', author_id: 'demo-owner-2', author_name: 'Amina', author_team: 'Demo Team Aqbota', author_city: 'Алматы',
    category: 'robot', title: 'Гироскоп SPIKE уплывает на длинных миссиях',
    body: 'После 40 секунд робот уводит на 3–4 градуса. Сбрасываете ли вы гироскоп перед каждым заездом?',
    attachments: [], accepted_reply_id: null, is_pinned: false, is_locked: false, is_hidden: false,
    reply_count: 0, last_activity_at: hoursAgo(50), created_at: hoursAgo(50),
  },
]
const SEED_REPLIES: ForumReply[] = [
  {
    id: 'demo-reply-1', topic_id: 'demo-topic-1', author_id: 'demo-owner-1', author_name: 'Aruzhan', author_team: 'Demo Team Saryarka',
    author_city: 'Караганда', body: 'Нам помогло написать в местный университет на кафедру экологии: там охотно отвечают и даже приглашают в лабораторию.',
    attachments: [], created_at: hoursAgo(5),
  },
]
const topics = () => read<ForumTopic[]>(K.topics, SEED_TOPICS)
const replies = () => read<ForumReply[]>(K.replies, SEED_REPLIES)
const demoMedia = (files: File[]): MediaFile[] =>
  files.map((f) => {
    const path = `demo-media/${crypto.randomUUID()}-${f.name}`
    blobUrls.set(path, URL.createObjectURL(f)) // demo only: lives until the tab is closed
    return { path, name: f.name, type: f.type, size: f.size, kind: f.type.startsWith('video/') ? 'video' : 'image' }
  })
const me = () => read<Profile | null>(K.profile, null)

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
  async recordConsent() {
    const p = read<Profile | null>(K.profile, null)
    if (p) write(K.profile, { ...p, consent_at: new Date().toISOString() })
  },
  async setAvatar(image) {
    // Demo: keep the photo inside the browser as a data URL.
    const dataUrl = await new Promise<string>((res) => {
      const r = new FileReader()
      r.onload = () => res(String(r.result))
      r.readAsDataURL(image)
    })
    const p = read<Profile | null>(K.profile, null)
    if (p) write(K.profile, { ...p, avatar_path: dataUrl })
    emit()
  },
  async removeAvatar() {
    const p = read<Profile | null>(K.profile, null)
    if (p) write(K.profile, { ...p, avatar_path: null })
    emit()
  },
  async avatarUrl(path) {
    return path
  },
  async authorAvatars(ids) {
    // Demo: only your own photo is known.
    const p = read<Profile | null>(K.profile, null)
    return p?.avatar_path && ids.includes(p.id) ? { [p.id]: p.avatar_path } : {}
  },
  async translateEvaluation(id) {
    // Demo reports are samples; nothing to translate.
    const ev = read<Evaluation[]>(K.evals, []).find((e) => e.id === id)
    if (!ev) throw new Error('Not found')
    return ev
  },
  async deleteAccount() {
    Object.values(K).forEach((k) => localStorage.removeItem(k))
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

  // ---------- Project Library (demo) ----------
  async listLibrary() {
    return pubs().filter((p) => !p.is_hidden || p.owner_id === myId())
  },
  async publicationForEvaluation(evaluationId) {
    return pubs().find((p) => p.evaluation_id === evaluationId) ?? null
  },
  async publish(evaluationId, settings) {
    const ev = read<Evaluation[]>(K.evals, []).find((e) => e.id === evaluationId)
    const me = read<Profile | null>(K.profile, null)
    if (!ev || !me) throw new Error('Evaluation not found')
    const pub: Publication = {
      id: crypto.randomUUID(), evaluation_id: ev.id, owner_id: me.id, team_name: ev.team_name, team_number: ev.team_number,
      city_region: me.city_region, project_title: ev.project_title, project_stage: ev.project_stage, theme_match: ev.theme_match,
      is_local_impact: ev.is_local_impact, ...settings, total_score: settings.show_score ? ev.total_score : null,
      is_hidden: false, created_at: new Date().toISOString(),
    }
    write(K.pubs, [pub, ...pubs()])
    // Simulate another team asking for access, so the Requests page can be tried out.
    write(K.reqs, [{
      id: crypto.randomUUID(), publication_id: pub.id, requester_id: 'demo-owner-1', requester_name: 'Aruzhan',
      requester_team: 'Demo Team Saryarka', requester_city: 'Караганда',
      message: 'Мы тоже работаем с пылью. Можно посмотреть, как вы сделали полив?', status: 'pending',
      created_at: new Date().toISOString(), decided_at: null,
    }, ...reqs()])
    return pub
  },
  async updatePublication(id, patch) {
    write(K.pubs, pubs().map((p) => {
      if (p.id !== id) return p
      const next = { ...p, ...patch }
      const ev = read<Evaluation[]>(K.evals, []).find((e) => e.id === p.evaluation_id)
      return { ...next, total_score: next.show_score ? ev?.total_score ?? p.total_score : null }
    }))
  },
  async unpublish(id) {
    write(K.pubs, pubs().filter((p) => p.id !== id))
    write(K.reqs, reqs().filter((r) => r.publication_id !== id))
  },
  async myRequests() {
    return reqs().filter((r) => r.requester_id === myId()).map(withPub)
  },
  async incomingRequests() {
    const mine = new Set(pubs().filter((p) => p.owner_id === myId()).map((p) => p.id))
    return reqs().filter((r) => mine.has(r.publication_id)).map(withPub)
  },
  async requestAccess(publicationId, message) {
    const me = read<Profile | null>(K.profile, null)
    write(K.reqs, [{
      id: crypto.randomUUID(), publication_id: publicationId, requester_id: myId(), requester_name: me?.full_name ?? '',
      requester_team: me?.team_name ?? '', requester_city: me?.city_region ?? '', message, status: 'pending',
      created_at: new Date().toISOString(), decided_at: null,
    }, ...reqs()])
  },
  async cancelRequest(id) {
    write(K.reqs, reqs().filter((r) => r.id !== id))
  },
  async decideRequest(id, status) {
    write(K.reqs, reqs().map((r) => (r.id === id ? { ...r, status, decided_at: new Date().toISOString() } : r)))
  },
  async listComments(publicationId) {
    return read<PubComment[]>(K.comments, []).filter((c) => c.publication_id === publicationId)
  },
  async addComment(publicationId, body, opts) {
    const me = read<Profile | null>(K.profile, null)
    const all = read<PubComment[]>(K.comments, [])
    const parent = all.find((c) => c.id === opts?.parentId)
    const attachments = demoMedia(opts?.files ?? [])
    write(K.comments, [...all, {
      id: crypto.randomUUID(), publication_id: publicationId, parent_id: parent ? parent.parent_id ?? parent.id : null,
      author_id: myId(), author_name: me?.full_name ?? '', author_team: me?.team_name ?? '', body, attachments,
      created_at: new Date().toISOString(),
    }])
  },
  async deleteComment(comment) {
    write(K.comments, read<PubComment[]>(K.comments, []).filter((c) => c.id !== comment.id && c.parent_id !== comment.id))
  },
  async mediaUrls(paths) {
    return Object.fromEntries(paths.map((p) => [p, blobUrls.get(p) ?? '']))
  },
  // ---------- Forum (demo) ----------
  async listTopics() {
    return [...topics()]
      .filter((t) => !t.is_hidden || t.author_id === myId() || me()?.is_admin)
      .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.last_activity_at.localeCompare(a.last_activity_at))
  },
  async getTopic(id) {
    return topics().find((t) => t.id === id) ?? null
  },
  async createTopic(input, files) {
    const p = me()
    const t: ForumTopic = {
      id: crypto.randomUUID(), author_id: myId(), author_name: p?.full_name ?? '', author_team: p?.team_name ?? '',
      author_city: p?.city_region ?? '', ...input, attachments: demoMedia(files), accepted_reply_id: null,
      is_pinned: false, is_locked: false, is_hidden: false, reply_count: 0,
      last_activity_at: new Date().toISOString(), created_at: new Date().toISOString(),
    }
    write(K.topics, [t, ...topics()])
    return t
  },
  async moderateTopic(id, patch) {
    write(K.topics, topics().map((t) => (t.id === id ? { ...t, ...patch } : t)))
  },
  async setBestAnswer(topicId, replyId) {
    write(K.topics, topics().map((t) => (t.id === topicId ? { ...t, accepted_reply_id: replyId } : t)))
  },
  async deleteTopic(topic) {
    write(K.topics, topics().filter((t) => t.id !== topic.id))
    write(K.replies, replies().filter((r) => r.topic_id !== topic.id))
  },
  async listReplies(topicId) {
    return replies().filter((r) => r.topic_id === topicId)
  },
  async addReply(topicId, body, files) {
    const p = me()
    write(K.replies, [...replies(), {
      id: crypto.randomUUID(), topic_id: topicId, author_id: myId(), author_name: p?.full_name ?? '', author_team: p?.team_name ?? '',
      author_city: p?.city_region ?? '', body, attachments: demoMedia(files), created_at: new Date().toISOString(),
    }])
    write(K.topics, topics().map((t) => (t.id === topicId ? { ...t, reply_count: t.reply_count + 1, last_activity_at: new Date().toISOString() } : t)))
  },
  async deleteReply(reply) {
    write(K.replies, replies().filter((r) => r.id !== reply.id))
    write(K.topics, topics().map((t) => (t.id === reply.topic_id
      ? { ...t, reply_count: Math.max(0, t.reply_count - 1), accepted_reply_id: t.accepted_reply_id === reply.id ? null : t.accepted_reply_id }
      : t)))
  },
}
