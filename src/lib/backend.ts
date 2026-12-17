import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type {
  AccessRequest,
  EvaluateRequest,
  Evaluation,
  EvaluationListItem,
  MediaFile,
  Profile,
  PubComment,
  Publication,
  PublicationSettings,
  RequestStatus,
  UploadedFile,
} from './types'
import { demoBackend } from './demo'

export type ProfileFields = Pick<Profile, 'full_name' | 'team_name' | 'team_number' | 'city_region' | 'role'>

export interface AdminProfileRow extends Profile {
  evaluations_count: number
}

export interface Backend {
  mode: 'supabase' | 'demo'
  googleEnabled: boolean
  getProfile(): Promise<Profile | null>
  onAuthChange(cb: () => void): () => void
  signIn(email: string, password: string): Promise<void>
  /** Returns true when the user must confirm their email first */
  signUp(email: string, password: string, fields: ProfileFields): Promise<boolean>
  signInWithGoogle(): Promise<void>
  signOut(): Promise<void>
  updateProfile(fields: ProfileFields): Promise<void>
  uploadFile(file: File, kind: UploadedFile['kind']): Promise<UploadedFile>
  evaluate(req: EvaluateRequest): Promise<Evaluation>
  listMyEvaluations(): Promise<EvaluationListItem[]>
  getEvaluation(id: string): Promise<Evaluation | null>
  fileUrl(path: string): Promise<string>
  adminProfiles(): Promise<AdminProfileRow[]>
  adminEvaluations(): Promise<EvaluationListItem[]>

  // Project Library
  listLibrary(): Promise<Publication[]>
  publicationForEvaluation(evaluationId: string): Promise<Publication | null>
  publish(evaluationId: string, settings: PublicationSettings): Promise<Publication>
  updatePublication(id: string, patch: Partial<PublicationSettings> & { is_hidden?: boolean }): Promise<void>
  unpublish(id: string): Promise<void>
  /** Requests I sent, with their publication */
  myRequests(): Promise<AccessRequest[]>
  /** Requests other teams sent to my publications */
  incomingRequests(): Promise<AccessRequest[]>
  requestAccess(publicationId: string, message: string): Promise<void>
  cancelRequest(id: string): Promise<void>
  decideRequest(id: string, status: RequestStatus): Promise<void>
  listComments(publicationId: string): Promise<PubComment[]>
  addComment(publicationId: string, body: string, opts?: { parentId?: string | null; files?: File[] }): Promise<void>
  deleteComment(comment: PubComment): Promise<void>
  /** Signed URLs for discussion photos/videos, keyed by path */
  mediaUrls(paths: string[]): Promise<Record<string, string>>
}

const LIST_COLUMNS =
  'id,user_id,team_name,team_number,project_title,project_stage,theme_match,is_local_impact,total_score,core_values_score,effectiveness_score,scalability_score,created_at'

export const BUCKET = 'project-uploads'
export const MEDIA_BUCKET = 'comment-media'

function safeName(name: string) {
  const dot = name.lastIndexOf('.')
  const ext = dot > -1 ? name.slice(dot).toLowerCase() : ''
  const base = (dot > -1 ? name.slice(0, dot) : name)
    .normalize('NFKD')
    .replace(/[^\w-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60)
  return (base || 'file') + ext
}

function supabaseBackend(sb: SupabaseClient): Backend {
  const uid = async () => {
    const { data } = await sb.auth.getSession()
    const id = data.session?.user.id
    if (!id) throw new Error('Not signed in')
    return id
  }

  return {
    mode: 'supabase',
    googleEnabled: import.meta.env.VITE_ENABLE_GOOGLE === 'true',

    async getProfile() {
      const { data } = await sb.auth.getSession()
      const user = data.session?.user
      if (!user) return null
      const { data: profile, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle()
      if (error) throw error
      // Profile row is created by a DB trigger; it can lag for a moment after OAuth sign-up.
      return (
        profile ?? {
          id: user.id,
          email: user.email ?? '',
          full_name: (user.user_metadata?.full_name as string) ?? '',
          team_name: '',
          team_number: null,
          city_region: '',
          role: 'participant',
          is_admin: false,
          created_at: user.created_at,
        }
      )
    },

    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') cb()
      })
      return () => data.subscription.unsubscribe()
    },

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw error
    },

    async signUp(email, password, fields) {
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: fields, emailRedirectTo: window.location.origin + window.location.pathname },
      })
      if (error) throw error
      return !data.session
    },

    async signInWithGoogle() {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + window.location.pathname },
      })
      if (error) throw error
    },

    async signOut() {
      await sb.auth.signOut()
    },

    async updateProfile(fields) {
      const id = await uid()
      const { error } = await sb.from('profiles').update(fields).eq('id', id)
      if (error) throw error
    },

    async uploadFile(file, kind) {
      const id = await uid()
      const path = `${id}/${crypto.randomUUID()}-${safeName(file.name)}`
      const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false })
      if (error) throw error
      return { path, name: file.name, type: file.type, size: file.size, kind }
    },

    async evaluate(req) {
      const { data, error } = await sb.functions.invoke('evaluate-project', { body: req })
      if (error) {
        // FunctionsHttpError carries the response; surface the server's message.
        const ctx = (error as { context?: Response }).context
        if (ctx && typeof ctx.json === 'function') {
          const body = await ctx.json().catch(() => null)
          if (body?.error) throw Object.assign(new Error(body.error), { code: body.code })
        }
        throw error
      }
      return data as Evaluation
    },

    async listMyEvaluations() {
      const id = await uid()
      const { data, error } = await sb
        .from('evaluations')
        .select(LIST_COLUMNS)
        .eq('user_id', id)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as EvaluationListItem[]
    },

    async getEvaluation(id) {
      const { data, error } = await sb.from('evaluations').select('*').eq('id', id).maybeSingle()
      if (error) throw error
      return data as Evaluation | null
    },

    async fileUrl(path) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 60 * 30)
      if (error) throw error
      return data.signedUrl
    },

    async adminProfiles() {
      const [{ data: profiles, error }, { data: counts, error: e2 }] = await Promise.all([
        sb.from('profiles').select('*').order('created_at', { ascending: false }),
        sb.from('evaluations').select('user_id'),
      ])
      if (error) throw error
      if (e2) throw e2
      const byUser = new Map<string, number>()
      for (const r of counts ?? []) byUser.set(r.user_id, (byUser.get(r.user_id) ?? 0) + 1)
      return (profiles ?? []).map((p) => ({ ...(p as Profile), evaluations_count: byUser.get(p.id) ?? 0 }))
    },

    async adminEvaluations() {
      const { data, error } = await sb.from('evaluations').select(LIST_COLUMNS).order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as EvaluationListItem[]
    },

    // ---------- Project Library ----------
    async listLibrary() {
      const { data, error } = await sb.from('publications').select('*').order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as Publication[]
    },

    async publicationForEvaluation(evaluationId) {
      const { data, error } = await sb.from('publications').select('*').eq('evaluation_id', evaluationId).maybeSingle()
      if (error) throw error
      return data as Publication | null
    },

    async publish(evaluationId, settings) {
      // Team, city, title and score are filled in by a database trigger, not trusted from here.
      const { data, error } = await sb
        .from('publications')
        .insert({ evaluation_id: evaluationId, ...settings })
        .select('*')
        .single()
      if (error) throw error
      return data as Publication
    },

    async updatePublication(id, patch) {
      const { error } = await sb.from('publications').update(patch).eq('id', id)
      if (error) throw error
    },

    async unpublish(id) {
      const { error } = await sb.from('publications').delete().eq('id', id)
      if (error) throw error
    },

    async myRequests() {
      const id = await uid()
      const { data, error } = await sb
        .from('access_requests')
        .select('*, publication:publications(id,project_title,team_name,evaluation_id)')
        .eq('requester_id', id)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as AccessRequest[]
    },

    async incomingRequests() {
      const id = await uid()
      const { data: mine, error: e1 } = await sb.from('publications').select('id').eq('owner_id', id)
      if (e1) throw e1
      const ids = (mine ?? []).map((p) => p.id)
      if (!ids.length) return []
      const { data, error } = await sb
        .from('access_requests')
        .select('*, publication:publications(id,project_title,team_name,evaluation_id)')
        .in('publication_id', ids)
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as AccessRequest[]
    },

    async requestAccess(publicationId, message) {
      const { error } = await sb.from('access_requests').insert({ publication_id: publicationId, message })
      if (error) throw error
    },

    async cancelRequest(id) {
      const { error } = await sb.from('access_requests').delete().eq('id', id)
      if (error) throw error
    },

    async decideRequest(id, status) {
      const { error } = await sb.from('access_requests').update({ status }).eq('id', id)
      if (error) throw error
    },

    async listComments(publicationId) {
      const { data, error } = await sb
        .from('publication_comments')
        .select('*')
        .eq('publication_id', publicationId)
        .order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as PubComment[]
    },

    async addComment(publicationId, body, opts) {
      const me = await uid()
      const attachments: MediaFile[] = []
      for (const file of opts?.files ?? []) {
        const path = `${publicationId}/${me}/${crypto.randomUUID()}-${safeName(file.name)}`
        const { error } = await sb.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
        if (error) throw error
        attachments.push({ path, name: file.name, type: file.type, size: file.size, kind: file.type.startsWith('video/') ? 'video' : 'image' })
      }
      const { error } = await sb
        .from('publication_comments')
        .insert({ publication_id: publicationId, body, parent_id: opts?.parentId ?? null, attachments })
      if (error) {
        if (attachments.length) await sb.storage.from(MEDIA_BUCKET).remove(attachments.map((a) => a.path))
        throw error
      }
    },

    async deleteComment(comment) {
      const { error } = await sb.from('publication_comments').delete().eq('id', comment.id)
      if (error) throw error
      // Replies are removed by the database (cascade); clean up this comment's files.
      const paths = (comment.attachments ?? []).map((a) => a.path)
      if (paths.length) await sb.storage.from(MEDIA_BUCKET).remove(paths)
    },

    async mediaUrls(paths) {
      if (!paths.length) return {}
      const { data, error } = await sb.storage.from(MEDIA_BUCKET).createSignedUrls(paths, 60 * 60)
      if (error) throw error
      const out: Record<string, string> = {}
      for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl
      return out
    },
  }
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const backend: Backend =
  url && key ? supabaseBackend(createClient(url, key, { auth: { flowType: 'pkce' } })) : demoBackend
