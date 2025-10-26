import { create } from 'zustand'

export interface AuthUser {
  id: string
  email: string
  name: string
}

export interface AuthSession {
  user: AuthUser
  csrfToken: string
}

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated'

interface AuthState {
  user: AuthUser | null
  csrfToken: string | null
  status: AuthStatus
  setStatus: (status: AuthStatus) => void
  setSession: (session: AuthSession) => void
  updateUser: (updates: Partial<AuthUser>) => void
  setCsrfToken: (csrfToken: string | null) => void
  clearSession: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  csrfToken: null,
  status: 'idle',
  setStatus: (status) => set({ status }),
  setSession: (session) =>
    set({
      user: session.user,
      csrfToken: session.csrfToken,
      status: 'authenticated',
    }),
  updateUser: (updates) =>
    set((state) =>
      state.user
        ? {
            user: { ...state.user, ...updates },
          }
        : {},
    ),
  setCsrfToken: (csrfToken) => set({ csrfToken }),
  clearSession: () => set({ user: null, csrfToken: null, status: 'unauthenticated' }),
}))
