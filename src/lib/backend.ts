import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type {
  AccessRequest,
  EvaluateRequest,
  Evaluation,
  EvaluationListItem,
  ForumCategory,
  ForumReply,
  ForumTopic,
  Lang,
  MediaFile,
  Profile,
  PubComment,
  Publication,
  PublicationSettings,
  RequestStatus,
  TopicModeration,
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
  /** Remembers that the user agreed to the privacy policy (stored in their auth metadata) */
  recordConsent(): Promise<void>
  /** Deletes the account, its files and everything linked to it. Cannot be undone. */
  deleteAccount(): Promise<void>
  /** Saves a square JPEG as the profile photo, replacing the previous one */
  setAvatar(image: Blob): Promise<void>
  removeAvatar(): Promise<void>
  /** Viewable URL for a profile photo path (cached) */
  avatarUrl(path: string): Promise<string>
  /** Avatar paths of other users (forum authors), keyed by user id */
  authorAvatars(ids: string[]): Promise<Record<string, string>>
  /** Translates the report texts into `language` once and stores the translation */
  translateEvaluation(id: string, language: Lang): Promise<Evaluation>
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
  /** Signed URLs for discussion/forum photos and videos, keyed by path */
  mediaUrls(paths: string[], bucket?: MediaBucket): Promise<Record<string, string>>

  // Forum
  listTopics(): Promise<ForumTopic[]>
  getTopic(id: string): Promise<ForumTopic | null>
  createTopic(input: { category: ForumCategory; title: string; body: string }, files: File[]): Promise<ForumTopic>
  moderateTopic(id: string, patch: TopicModeration): Promise<void>
  setBestAnswer(topicId: string, replyId: string | null): Promise<void>
  deleteTopic(topic: ForumTopic): Promise<void>
  listReplies(topicId: string): Promise<ForumReply[]>
  addReply(topicId: string, body: string, files: File[]): Promise<void>
  deleteReply(reply: ForumReply): Promise<void>
}

export type MediaBucket = 'comment-media' | 'forum-media'

// Signed avatar URLs live an hour; keep them for the session instead of asking again on every render.
const avatarCache = new Map<string, string>()

const mediaKind = (f: File): MediaFile['kind'] => (f.type.startsWith('video/') ? 'video' : 'image')

const LIST_COLUMNS =
  'id,user_id,team_name,team_number,project_title,project_stage,theme_match,is_local_impact,total_score,core_values_score,effectiveness_score,scalability_score,created_at'

export const BUCKET = 'project-uploads'
export const MEDIA_BUCKET = 'comment-media'
export const FORUM_BUCKET = 'forum-media'
export const AVATAR_BUCKET = 'avatars'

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

  const uploadForum = async (files: File[]): Promise<MediaFile[]> => {
    const me = await uid()
    const out: MediaFile[] = []
    for (const file of files) {
      const path = `${me}/${crypto.randomUUID()}-${safeName(file.name)}`
      const { error } = await sb.storage.from(FORUM_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
      if (error) {
        await removeForum(out)
        throw error
      }
      out.push({ path, name: file.name, type: file.type, size: file.size, kind: mediaKind(file) })
    }
    return out
  }
  const removeForum = async (items: MediaFile[]) => {
    if (items.length) await sb.storage.from(FORUM_BUCKET).remove(items.map((a) => a.path))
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
        // consent_at: the sign-up form only submits after the privacy checkbox is ticked
        options: { data: { ...fields, consent_at: new Date().toISOString() }, emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
      })
      if (error) throw error
      return !data.session
    },

    async signInWithGoogle() {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + import.meta.env.BASE_URL },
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

    async recordConsent() {
      const { error } = await sb.auth.updateUser({ data: { consent_at: new Date().toISOString() } })
      if (error) throw error
    },

    async setAvatar(image) {
      const id = await uid()
      const { data: prev } = await sb.from('profiles').select('avatar_path').eq('id', id).maybeSingle()
      const path = `${id}/${crypto.randomUUID()}.jpg`
      const { error } = await sb.storage.from(AVATAR_BUCKET).upload(path, image, { contentType: 'image/jpeg', upsert: false })
      if (error) throw error
      const { error: e2 } = await sb.from('profiles').update({ avatar_path: path }).eq('id', id)
      if (e2) {
        await sb.storage.from(AVATAR_BUCKET).remove([path])
        throw e2
      }
      if (prev?.avatar_path) await sb.storage.from(AVATAR_BUCKET).remove([prev.avatar_path])
    },

    async removeAvatar() {
      const id = await uid()
      const { data: prev } = await sb.from('profiles').select('avatar_path').eq('id', id).maybeSingle()
      const { error } = await sb.from('profiles').update({ avatar_path: null }).eq('id', id)
      if (error) throw error
      if (prev?.avatar_path) await sb.storage.from(AVATAR_BUCKET).remove([prev.avatar_path])
    },

    async avatarUrl(path) {
      const cached = avatarCache.get(path)
      if (cached) return cached
      const { data, error } = await sb.storage.from(AVATAR_BUCKET).createSignedUrl(path, 60 * 60)
      if (error) throw error
      avatarCache.set(path, data.signedUrl)
      return data.signedUrl
    },

    async authorAvatars(ids) {
      const unique = [...new Set(ids)].slice(0, 200)
      if (!unique.length) return {}
      const { data, error } = await sb.rpc('author_avatars', { ids: unique })
      if (error) throw error
      return Object.fromEntries(((data ?? []) as { id: string; avatar_path: string }[]).map((r) => [r.id, r.avatar_path]))
    },

    async translateEvaluation(id, language) {
      const { data, error } = await sb.functions.invoke('evaluate-project', { body: { action: 'translate', evaluation_id: id, language } })
      if (error) {
        const ctx = (error as { context?: Response }).context
        const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null
        throw new Error(body?.error ?? error.message)
      }
      return data as Evaluation
    },

    async deleteAccount() {
      const id = await uid()
      // Files go first, through the Storage API (the database does not delete storage files).
      const clearFolder = async (bucket: string) => {
        const { data } = await sb.storage.from(bucket).list(id, { limit: 1000 })
        if (data?.length) await sb.storage.from(bucket).remove(data.map((f) => `${id}/${f.name}`))
      }
      await clearFolder(BUCKET)
      await clearFolder(FORUM_BUCKET)
      await clearFolder(AVATAR_BUCKET)
      const { data: mine } = await sb.from('publication_comments').select('attachments').eq('author_id', id)
      const media = (mine ?? []).flatMap((c) => ((c.attachments ?? []) as MediaFile[]).map((a) => a.path))
      if (media.length) await sb.storage.from(MEDIA_BUCKET).remove(media)
      // Then the account itself; profiles, evaluations, publications, comments and topics cascade.
      const { error } = await sb.rpc('delete_my_account')
      if (error) throw error
      await sb.auth.signOut()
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
        attachments.push({ path, name: file.name, type: file.type, size: file.size, kind: mediaKind(file) })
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

    async mediaUrls(paths, bucket = MEDIA_BUCKET) {
      if (!paths.length) return {}
      const { data, error } = await sb.storage.from(bucket).createSignedUrls(paths, 60 * 60)
      if (error) throw error
      const out: Record<string, string> = {}
      for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl
      return out
    },

    // ---------- Forum ----------
    async listTopics() {
      const { data, error } = await sb
        .from('forum_topics')
        .select('*')
        .order('is_pinned', { ascending: false })
        .order('last_activity_at', { ascending: false })
        .limit(300)
      if (error) throw error
      return (data ?? []) as ForumTopic[]
    },

    async getTopic(id) {
      const { data, error } = await sb.from('forum_topics').select('*').eq('id', id).maybeSingle()
      if (error) throw error
      return data as ForumTopic | null
    },

    async createTopic(input, files) {
      const attachments = await uploadForum(files)
      const { data, error } = await sb.from('forum_topics').insert({ ...input, attachments }).select('*').single()
      if (error) {
        await removeForum(attachments)
        throw error
      }
      return data as ForumTopic
    },

    async moderateTopic(id, patch) {
      const { error } = await sb.from('forum_topics').update(patch).eq('id', id)
      if (error) throw error
    },

    async setBestAnswer(topicId, replyId) {
      const { error } = await sb.from('forum_topics').update({ accepted_reply_id: replyId }).eq('id', topicId)
      if (error) throw error
    },

    async deleteTopic(topic) {
      const replies = await this.listReplies(topic.id)
      const { error } = await sb.from('forum_topics').delete().eq('id', topic.id)
      if (error) throw error
      // Files of the topic and its replies (those this user may delete; admins may delete all).
      await removeForum([...topic.attachments, ...replies.flatMap((r) => r.attachments)])
    },

    async listReplies(topicId) {
      const { data, error } = await sb.from('forum_replies').select('*').eq('topic_id', topicId).order('created_at', { ascending: true })
      if (error) throw error
      return (data ?? []) as ForumReply[]
    },

    async addReply(topicId, body, files) {
      const attachments = await uploadForum(files)
      const { error } = await sb.from('forum_replies').insert({ topic_id: topicId, body, attachments })
      if (error) {
        await removeForum(attachments)
        throw error
      }
    },

    async deleteReply(reply) {
      const { error } = await sb.from('forum_replies').delete().eq('id', reply.id)
      if (error) throw error
      await removeForum(reply.attachments)
    },
  }
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const backend: Backend =
  url && key ? supabaseBackend(createClient(url, key, { auth: { flowType: 'pkce' } })) : demoBackend
