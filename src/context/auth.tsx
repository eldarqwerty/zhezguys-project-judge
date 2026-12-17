import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { backend } from '../lib/backend'
import type { Profile } from '../lib/types'

interface AuthValue {
  profile: Profile | null
  loading: boolean
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthValue>({ profile: null, loading: true, refresh: async () => {} })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      setProfile(await backend.getProfile())
    } catch (e) {
      console.error(e)
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    return backend.onAuthChange(() => {
      refresh()
    })
  }, [refresh])

  return <AuthContext.Provider value={{ profile, loading, refresh }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

export const profileComplete = (p: Profile | null) => !!p && !!p.team_name && !!p.city_region && !!p.full_name
