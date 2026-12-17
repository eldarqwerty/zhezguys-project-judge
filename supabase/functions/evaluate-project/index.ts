// Supabase Edge Function: evaluate-project
// Receives a team's materials, sends them to Google Gemini with the official FLL rubric,
// enforces the judging rules server-side and stores the result in `evaluations`.
// The Gemini key never leaves the server.

import { createClient } from 'npm:@supabase/supabase-js@2'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import { CRITERION_IDS, RESPONSE_SCHEMA, systemPrompt } from './prompt.ts'

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? ''
const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash'
const DAILY_LIMIT = Number(Deno.env.get('EVAL_DAILY_LIMIT') ?? '10')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const BUCKET = 'project-uploads'
const GEMINI = Deno.env.get('GEMINI_BASE_URL') ?? 'https://generativelanguage.googleapis.com'

const CORE_VALUES = new Set(['identify_research', 'design_team', 'create_innovation', 'communicate_impact', 'communicate_pride'])
const SECTION_TITLES: Record<string, string> = {
  identify: 'IDENTIFY: problem and research',
  design: 'DESIGN: plan and teamwork',
  create: 'CREATE: solution and prototype',
  iterate: 'ITERATE: feedback and improvements',
  communicate: 'COMMUNICATE: presentation and impact',
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const fail = (status: number, error: string, code = 'error') => json({ error, code }, status)

type Lang = 'en' | 'ru' | 'kk'
interface UploadedFile { path: string; name: string; type: string; size: number; kind: 'pdf' | 'image' }
interface Body {
  project_title: string
  problem_scope: 'local' | 'global'
  project_stage: 'concept' | 'prototype' | 'mvp'
  sections: Record<string, string>
  files: UploadedFile[]
  language: Lang
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const clampInt = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo
}
const strList = (v: unknown, max = 8) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string' && s.trim()).slice(0, max) : [])

function parseBody(raw: unknown): Body | string {
  const b = raw as Partial<Body>
  if (!b || typeof b !== 'object') return 'Invalid request body'
  const title = str(b.project_title, 160).trim()
  if (!title) return 'project_title is required'
  if (!['concept', 'prototype', 'mvp'].includes(b.project_stage as string)) return 'Invalid project_stage'
  const sections: Record<string, string> = {}
  for (const k of Object.keys(SECTION_TITLES)) sections[k] = str(b.sections?.[k], 6000).trim()
  const files = (Array.isArray(b.files) ? b.files : []).slice(0, 8).filter(
    (f) => f && typeof f.path === 'string' && (f.kind === 'pdf' || f.kind === 'image'),
  )
  return {
    project_title: title,
    problem_scope: b.problem_scope === 'global' ? 'global' : 'local',
    project_stage: b.project_stage as Body['project_stage'],
    sections,
    files,
    language: (['en', 'ru', 'kk'] as const).includes(b.language as Lang) ? (b.language as Lang) : 'ru',
  }
}

// ---------- Gemini helpers ----------------------------------------------------

/** Upload a PDF through the Gemini Files API (avoids the ~20 MB inline request limit). */
async function uploadToGemini(bytes: Uint8Array<ArrayBuffer>, mimeType: string, displayName: string) {
  const start = await fetch(`${GEMINI}/upload/v1beta/files`, {
    method: 'POST',
    headers: {
      'x-goog-api-key': GEMINI_API_KEY,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(bytes.byteLength),
      'X-Goog-Upload-Header-Content-Type': mimeType,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: displayName.slice(0, 100) } }),
  })
  const uploadUrl = start.headers.get('x-goog-upload-url')
  if (!start.ok || !uploadUrl) throw new Error(`Gemini file upload start failed (${start.status})`)

  const up = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
    body: bytes,
  })
  if (!up.ok) throw new Error(`Gemini file upload failed (${up.status})`)
  let file = (await up.json()).file as { name: string; uri: string; mimeType: string; state: string }

  for (let i = 0; i < 30 && file.state === 'PROCESSING'; i++) {
    await new Promise((r) => setTimeout(r, 1000))
    file = await (await fetch(`${GEMINI}/v1beta/${file.name}`, { headers: { 'x-goog-api-key': GEMINI_API_KEY } })).json()
  }
  if (file.state !== 'ACTIVE') throw new Error(`Gemini could not process “${displayName}”`)
  return file
}

async function deleteGeminiFile(name: string) {
  await fetch(`${GEMINI}/v1beta/${name}`, { method: 'DELETE', headers: { 'x-goog-api-key': GEMINI_API_KEY } }).catch(() => {})
}

async function callGemini(body: unknown) {
  let last = ''
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${GEMINI}/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) {
      const data = await res.json()
      const text = data?.candidates?.[0]?.content?.parts?.filter((p: { text?: string; thought?: boolean }) => p.text && !p.thought).map((p: { text: string }) => p.text).join('')
      if (!text) throw new Error(`Empty response from Gemini (${data?.candidates?.[0]?.finishReason ?? data?.promptFeedback?.blockReason ?? 'unknown'})`)
      return JSON.parse(text)
    }
    last = `${res.status} ${(await res.text()).slice(0, 300)}`
    if (res.status !== 429 && res.status < 500) break
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)))
  }
  throw new Error(`Gemini request failed: ${last}`)
}

// ---------- rule enforcement --------------------------------------------------

const OFF_TOPIC_NOTE: Record<Lang, string> = {
  en: 'Set to Beginning: the project does not match the BIOGLOW season theme.',
  ru: 'Снижено до Beginning: проект не соответствует теме сезона BIOGLOW.',
  kk: 'Beginning деңгейіне төмендетілді: жоба BIOGLOW маусымының тақырыбына сәйкес емес.',
}

function normalise(ai: Record<string, any>, req: Body) {
  const theme = ['aligned', 'partial', 'off_topic'].includes(ai.theme_match) ? ai.theme_match : 'partial'
  const rubric: Record<string, { score: number; justification: string; exceeds_comment?: string }> = {}

  for (const id of CRITERION_IDS) {
    const r = ai.rubric?.[id] ?? {}
    let score = clampInt(r.score, 1, 4)
    const justification = str(r.justification, 800).trim()
    const exceeds = str(r.exceeds_comment, 600).trim()
    // Exceeds without a written reason is not allowed by the rubric.
    if (score === 4 && !exceeds) score = 3
    rubric[id] = { score, justification }
    if (score === 4) rubric[id].exceeds_comment = exceeds
  }

  // Off-topic projects get Beginning in IDENTIFY, no matter what the model returned.
  if (theme === 'off_topic') {
    for (const id of ['identify_problem', 'identify_research']) {
      if (rubric[id].score > 1) rubric[id].justification = `${rubric[id].justification} ${OFF_TOPIC_NOTE[req.language]}`.trim()
      rubric[id].score = 1
      delete rubric[id].exceeds_comment
    }
  }

  let total = 0
  let coreValues = 0
  for (const id of CRITERION_IDS) {
    total += rubric[id].score
    if (CORE_VALUES.has(id)) coreValues += rubric[id].score
  }

  const mvpBonus = req.project_stage === 'mvp' && ai.evidence_of_working_mvp === true
  const effectiveness = clampInt(ai.effectiveness_score, 1, 10)
  const scalability = clampInt(ai.scalability_score, 1, 10)
  const categories = new Set(['identify', 'design', 'create', 'iterate', 'communicate'])

  const feedback = {
    summary: str(ai.summary, 1500),
    theme: { match: theme, explanation: str(ai.theme_explanation, 1000), how_to_deepen: str(ai.how_to_deepen, 1000) },
    disqualification_risk: theme === 'off_topic' ? str(ai.disqualification_risk, 1000) : '',
    local_impact: { is_local: ai.is_local_impact === true, explanation: str(ai.local_impact_explanation, 1000) },
    stage: {
      mvp_bonus: mvpBonus,
      prototype_validated: !mvpBonus && req.project_stage !== 'concept' && rubric.create_model.score >= 3,
      explanation: str(ai.stage_explanation, 1000),
    },
    effectiveness: { score: effectiveness, explanation: str(ai.effectiveness_explanation, 1200), bottlenecks: strList(ai.bottlenecks, 6) },
    scalability: { score: scalability, explanation: str(ai.scalability_explanation, 1200) },
    strengths: strList(ai.strengths),
    risks: strList(ai.risks),
    improvements: (Array.isArray(ai.improvements) ? ai.improvements : [])
      .filter((i: any) => categories.has(i?.category) && typeof i?.advice === 'string' && i.advice.trim())
      .slice(0, 12)
      .map((i: any) => ({ category: i.category, advice: str(i.advice, 600) })),
    top3_to_exceeds: strList(ai.top3_to_exceeds, 3),
    model: GEMINI_MODEL,
    language: req.language,
  }

  return { theme, rubric, total, coreValues, effectiveness, scalability, feedback, isLocal: ai.is_local_impact === true }
}

// ---------- handler -------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fail(405, 'Method not allowed')
  if (!GEMINI_API_KEY) return fail(500, 'GEMINI_API_KEY is not set for this function', 'config')

  // Who is calling?
  const authHeader = req.headers.get('Authorization') ?? ''
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authHeader } } })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return fail(401, 'Sign in to run an evaluation', 'auth')

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  const { data: profile } = await admin.from('profiles').select('*').eq('id', user.id).maybeSingle()
  if (!profile?.team_name) return fail(400, 'Complete your team profile first', 'profile')

  // Daily limit protects the Gemini quota. Admins are not limited.
  if (!profile.is_admin && DAILY_LIMIT > 0) {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
    const { count } = await admin.from('evaluations').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since)
    if ((count ?? 0) >= DAILY_LIMIT) return fail(429, `Daily limit of ${DAILY_LIMIT} evaluations reached`, 'daily_limit')
  }

  let body: Body
  try {
    const parsed = parseBody(await req.json())
    if (typeof parsed === 'string') return fail(400, parsed, 'input')
    body = parsed
  } catch {
    return fail(400, 'Request body must be JSON', 'input')
  }

  // Only the caller's own uploads may be attached.
  for (const f of body.files) {
    if (!f.path.startsWith(`${user.id}/`) || f.path.includes('..')) return fail(403, 'File does not belong to you', 'files')
  }

  const inputText = Object.entries(body.sections)
    .filter(([, v]) => v)
    .map(([k, v]) => `## ${SECTION_TITLES[k]}\n${v}`)
    .join('\n\n')

  const materials = `<team_materials>
Team: ${profile.team_name}${profile.team_number ? ` (#${profile.team_number})` : ''}, ${profile.city_region}
Project title: ${body.project_title}
Problem scope stated by the team: ${body.problem_scope === 'local' ? 'local problem of their city/region' : 'global problem'}
Stage stated by the team: ${body.project_stage === 'concept' ? 'idea / drawing / 3D model' : body.project_stage === 'prototype' ? 'physical or digital prototype' : 'working MVP with real tests (verify!)'}
Attached files: ${body.files.map((f) => `${f.kind.toUpperCase()} “${f.name}”`).join(', ') || 'none'}

${inputText || '(no written description: judge from the attached files)'}
</team_materials>`

  const parts: Record<string, unknown>[] = [{ text: materials }]
  const geminiFiles: string[] = []

  try {
    for (const f of body.files) {
      const { data, error } = await admin.storage.from(BUCKET).download(f.path)
      if (error || !data) throw new Error(`Could not read “${f.name}” from storage`)
      const bytes = new Uint8Array(await data.arrayBuffer())
      const mime = data.type || f.type
      if (f.kind === 'pdf') {
        const gf = await uploadToGemini(bytes, 'application/pdf', f.name)
        geminiFiles.push(gf.name)
        parts.push({ text: `File: ${f.name}` }, { fileData: { mimeType: gf.mimeType, fileUri: gf.uri } })
      } else {
        parts.push({ text: `Image: ${f.name}` }, { inlineData: { mimeType: mime, data: encodeBase64(bytes) } })
      }
    }

    const ai = await callGemini({
      systemInstruction: { parts: [{ text: systemPrompt(body.language) }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 16384,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    })

    const n = normalise(ai, body)
    const { data: row, error } = await admin
      .from('evaluations')
      .insert({
        user_id: user.id,
        team_name: profile.team_name,
        team_number: profile.team_number,
        project_title: body.project_title,
        project_stage: body.project_stage,
        theme_match: n.theme,
        is_local_impact: n.isLocal,
        input_text: inputText,
        file_urls: body.files,
        rubric_scores: n.rubric,
        total_score: n.total,
        core_values_score: n.coreValues,
        effectiveness_score: n.effectiveness,
        scalability_score: n.scalability,
        ai_feedback: n.feedback,
      })
      .select('*')
      .single()
    if (error) throw new Error(`Could not save the evaluation: ${error.message}`)
    return json(row)
  } catch (e) {
    console.error(e)
    return fail(502, e instanceof Error ? e.message : String(e), 'ai')
  } finally {
    for (const name of geminiFiles) deleteGeminiFile(name)
  }
})
