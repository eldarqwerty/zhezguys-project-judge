export type Lang = 'en' | 'ru' | 'kk'

export type Role = 'participant' | 'coach' | 'judge'

export interface Profile {
  id: string
  email: string
  full_name: string
  team_name: string
  team_number: string | null
  city_region: string
  role: Role
  is_admin: boolean
  avatar_path?: string | null
  created_at: string
}

export type CategoryId = 'identify' | 'design' | 'create' | 'iterate' | 'communicate'

export type CriterionId =
  | 'identify_problem'
  | 'identify_research'
  | 'design_plan'
  | 'design_team'
  | 'create_innovation'
  | 'create_model'
  | 'iterate_sharing'
  | 'iterate_improvements'
  | 'communicate_impact'
  | 'communicate_pride'

export type Level = 1 | 2 | 3 | 4

export interface CriterionScore {
  score: Level
  justification: string
  exceeds_comment?: string
}

export type RubricScores = Record<CriterionId, CriterionScore>

export type ProjectStage = 'concept' | 'prototype' | 'mvp'
export type ThemeMatch = 'aligned' | 'partial' | 'off_topic'
export type ProblemScope = 'local' | 'global'

export interface UploadedFile {
  path: string
  name: string
  type: string
  size: number
  kind: 'pdf' | 'image'
}

export interface AiFeedback {
  summary: string
  theme: { match: ThemeMatch; explanation: string; how_to_deepen: string }
  disqualification_risk: string
  local_impact: { is_local: boolean; explanation: string }
  stage: { mvp_bonus: boolean; prototype_validated: boolean; explanation: string }
  effectiveness: { score: number; explanation: string; bottlenecks: string[] }
  scalability: { score: number; explanation: string }
  strengths: string[]
  risks: string[]
  improvements: { category: CategoryId; advice: string }[]
  top3_to_exceeds: string[]
  model?: string
  language?: Lang
  demo?: boolean
  /** Saved translations of the report texts, created on request */
  translations?: Partial<Record<Lang, FeedbackTranslation>>
}

/** Same texts as the report, in another language (rubric keeps justifications only). */
export interface FeedbackTranslation {
  summary: string
  theme: { explanation: string; how_to_deepen: string }
  disqualification_risk: string
  local_impact: { explanation: string }
  stage: { explanation: string }
  effectiveness: { explanation: string; bottlenecks: string[] }
  scalability: { explanation: string }
  strengths: string[]
  risks: string[]
  improvements: string[]
  top3_to_exceeds: string[]
  rubric: Partial<Record<CriterionId, { justification: string; exceeds_comment: string }>>
}

export interface Evaluation {
  id: string
  user_id: string
  team_name: string
  team_number: string | null
  project_title: string
  project_stage: ProjectStage
  theme_match: ThemeMatch
  is_local_impact: boolean
  input_text: string
  file_urls: UploadedFile[]
  rubric_scores: RubricScores
  total_score: number
  core_values_score: number
  effectiveness_score: number
  scalability_score: number
  ai_feedback: AiFeedback
  created_at: string
  /** Set by the server when the same materials were already evaluated */
  reused?: boolean
}

export type EvaluationListItem = Pick<
  Evaluation,
  | 'id'
  | 'user_id'
  | 'team_name'
  | 'team_number'
  | 'project_title'
  | 'project_stage'
  | 'theme_match'
  | 'is_local_impact'
  | 'total_score'
  | 'core_values_score'
  | 'effectiveness_score'
  | 'scalability_score'
  | 'created_at'
>

export interface ProjectSections {
  identify: string
  design: string
  create: string
  iterate: string
  communicate: string
}

export interface EvaluateRequest {
  project_title: string
  problem_scope: ProblemScope
  project_stage: ProjectStage
  sections: ProjectSections
  files: UploadedFile[]
  language: Lang
}

// ---------- Project Library ----------
export interface Publication {
  id: string
  evaluation_id: string
  owner_id: string
  team_name: string
  team_number: string | null
  city_region: string
  project_title: string
  project_stage: ProjectStage
  theme_match: ThemeMatch
  is_local_impact: boolean
  pitch: string
  show_score: boolean
  total_score: number | null
  share_files: boolean
  is_hidden: boolean
  created_at: string
}

export type PublicationSettings = Pick<Publication, 'pitch' | 'show_score' | 'share_files'>

export type RequestStatus = 'pending' | 'approved' | 'declined'

export interface AccessRequest {
  id: string
  publication_id: string
  requester_id: string
  requester_name: string
  requester_team: string
  requester_city: string
  message: string
  status: RequestStatus
  created_at: string
  decided_at: string | null
  publication?: Pick<Publication, 'id' | 'project_title' | 'team_name' | 'evaluation_id'> | null
}

export interface MediaFile {
  path: string
  name: string
  type: string
  size: number
  kind: 'image' | 'video'
}

export interface PubComment {
  id: string
  publication_id: string
  parent_id: string | null
  author_id: string
  author_name: string
  author_team: string
  body: string
  attachments: MediaFile[]
  created_at: string
}

// ---------- Forum ----------
export type ForumCategory = 'innovation' | 'robot' | 'core_values' | 'other'

export interface ForumTopic {
  id: string
  author_id: string
  author_name: string
  author_team: string
  author_city: string
  category: ForumCategory
  title: string
  body: string
  attachments: MediaFile[]
  accepted_reply_id: string | null
  is_pinned: boolean
  is_locked: boolean
  is_hidden: boolean
  reply_count: number
  last_activity_at: string
  created_at: string
}

export interface ForumReply {
  id: string
  topic_id: string
  author_id: string
  author_name: string
  author_team: string
  author_city: string
  body: string
  attachments: MediaFile[]
  created_at: string
}

export type TopicModeration = Partial<Pick<ForumTopic, 'is_pinned' | 'is_locked' | 'is_hidden'>>
