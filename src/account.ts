import { createClient } from '@supabase/supabase-js'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { levels, orderedIds } from './catalog'

export type Account = { id: string; name: string }
export type Progress = { completed: string[]; earned: number[] }
export type Completion = Progress & { newlyEarned: number[] }
export const emptyProgress: Progress = { completed: [], earned: [] }

interface AccountStore {
  mode: 'preview' | 'supabase'
  current(): Promise<Account | null>
  subscribe(update: (account: Account | null) => void): () => void
  authenticate(email: string, password: string, name: string, register: boolean): Promise<Account | null>
  signOut(): Promise<void>
  loadAvatar(account: Account): Promise<Blob | null>
  saveAvatar(account: Account, photo: Blob): Promise<void>
  removeAvatar(account: Account): Promise<void>
  progress(account: Account): Promise<Progress>
  complete(account: Account, poseId: string): Promise<Completion>
}

function sessionAccount(session: Session | null): Account | null {
  if (!session) return null
  const { id, email, user_metadata } = session.user
  return { id, name: typeof user_metadata.display_name === 'string' ? user_metadata.display_name : email?.split('@')[0] || 'Praktisi' }
}

class SupabaseAccountStore implements AccountStore {
  readonly mode = 'supabase'
  constructor(private readonly client: SupabaseClient) {}

  async current() {
    const { data, error } = await this.client.auth.getSession()
    if (error) throw error
    return sessionAccount(data.session)
  }

  subscribe(update: (account: Account | null) => void) {
    const { data } = this.client.auth.onAuthStateChange((_event, session) => update(sessionAccount(session)))
    return () => data.subscription.unsubscribe()
  }

  async authenticate(email: string, password: string, name: string, register: boolean) {
    const { data, error } = register
      ? await this.client.auth.signUp({ email, password, options: {
        data: { display_name: name },
        emailRedirectTo: new URL('/latihan', location.origin).href,
      } })
      : await this.client.auth.signInWithPassword({ email, password })
    if (error) throw error
    return sessionAccount(data.session)
  }

  async signOut() {
    const { error } = await this.client.auth.signOut()
    if (error) throw error
  }

  private avatars() { return this.client.storage.from('profile-avatars') }

  async loadAvatar(account: Account) {
    const files = await this.avatars().list(account.id, { search: 'avatar.jpg', limit: 1 })
    if (files.error) throw files.error
    if (!files.data.some(file => file.name === 'avatar.jpg')) return null
    const { data, error } = await this.avatars().download(`${account.id}/avatar.jpg`, {}, { cache: 'no-store' })
    if (error) throw error
    return data
  }

  async saveAvatar(account: Account, photo: Blob) {
    const { error } = await this.avatars().upload(`${account.id}/avatar.jpg`, photo, {
      contentType: 'image/jpeg', upsert: true, cacheControl: '0',
    })
    if (error) throw error
  }

  async removeAvatar(account: Account) {
    const { error } = await this.avatars().remove([`${account.id}/avatar.jpg`])
    if (error) throw error
  }

  async progress(account: Account) {
    const [poses, awards] = await Promise.all([
      this.client.from('pose_completions').select('pose_id').eq('user_id', account.id),
      this.client.from('user_achievements').select('milestone').eq('user_id', account.id),
    ])
    if (poses.error) throw poses.error
    if (awards.error) throw awards.error
    return { completed: poses.data.map(row => row.pose_id as string), earned: awards.data.map(row => row.milestone as number) }
  }

  async complete(_account: Account, poseId: string) {
    const { data, error } = await this.client.rpc('complete_pose', { p_pose_id: poseId })
    if (error) throw error
    return data as Completion
  }
}

class PreviewAccountStore implements AccountStore {
  readonly mode = 'preview'
  private readonly sessionKey = 'pozy-main-preview-session'

  async current() {
    return JSON.parse(localStorage.getItem(this.sessionKey) || 'null') as Account | null
  }

  subscribe() { return () => undefined }

  async authenticate(_email: string, _password: string, name: string) {
    const account = { id: name.trim().toLocaleLowerCase('id'), name: name.trim() }
    localStorage.setItem(this.sessionKey, JSON.stringify(account))
    return account
  }

  async signOut() { localStorage.removeItem(this.sessionKey) }

  private avatarKey(account: Account) { return 'pozy-main-avatar:' + account.id }

  async loadAvatar(account: Account) {
    const value = localStorage.getItem(this.avatarKey(account))
    return value ? (await fetch(value)).blob() : null
  }

  async saveAvatar(account: Account, photo: Blob) {
    const value = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Foto tidak bisa disimpan di browser.'))
      reader.readAsDataURL(photo)
    })
    localStorage.setItem(this.avatarKey(account), value)
  }

  async removeAvatar(account: Account) {
    localStorage.removeItem(this.avatarKey(account))
  }

  private key(account: Account) { return 'pozy-main-progress:' + account.id }

  async progress(account: Account) {
    const { completed } = JSON.parse(localStorage.getItem(this.key(account)) || JSON.stringify(emptyProgress)) as Progress
    return { completed, earned: levels.filter(level => completed.length >= level.count).map(level => level.count) }
  }

  async complete(account: Account, poseId: string) {
    const previous = await this.progress(account)
    const position = orderedIds.indexOf(poseId)
    if (position < 0 || !orderedIds.slice(0, position).every(id => previous.completed.includes(id))) {
      throw new Error('Selesaikan pose sebelumnya untuk membuka latihan ini.')
    }
    const completed = [...new Set([...previous.completed, poseId])]
    const earned = levels.filter(item => completed.length >= item.count).map(item => item.count)
    localStorage.setItem(this.key(account), JSON.stringify({ completed, earned }))
    return { completed, earned, newlyEarned: earned.filter(value => !previous.earned.includes(value)) }
  }
}

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
if (Boolean(url) !== Boolean(key)) throw new Error('Lengkapi URL dan publishable key Supabase di .env.local.')
export const accounts: AccountStore = url && key ? new SupabaseAccountStore(createClient(url, key)) : new PreviewAccountStore()

export function errorMessage(error: unknown) {
  return error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message : 'Terjadi kendala. Silakan coba lagi.'
}
