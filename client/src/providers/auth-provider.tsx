import { AxiosError } from 'axios'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'

import {
  authService,
  type LoginCredentials,
  type PasswordChangePayload,
  type PasswordResetPayload,
  type ProfileUpdatePayload,
  type SignupPayload,
} from '@/lib/auth-service'
import {
  useAuthStore,
  type AuthStatus,
  type AuthUser,
} from '@/store/auth-store'

interface AuthContextValue {
  user: AuthUser | null
  status: AuthStatus
  csrfToken: string | null
  isAuthenticated: boolean
  hasInitialized: boolean
  login: (credentials: LoginCredentials) => Promise<void>
  signup: (payload: SignupPayload) => Promise<void>
  logout: () => Promise<void>
  requestPasswordReset: (payload: PasswordResetPayload) => Promise<string | undefined>
  updateProfile: (payload: ProfileUpdatePayload) => Promise<void>
  changePassword: (payload: PasswordChangePayload) => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { message?: string } | undefined
    return data?.message ?? error.message ?? fallback
  }

  if (error instanceof Error) {
    return error.message || fallback
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    return error
  }

  return fallback
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const user = useAuthStore((state) => state.user)
  const csrfToken = useAuthStore((state) => state.csrfToken)
  const status = useAuthStore((state) => state.status)
  const setSession = useAuthStore((state) => state.setSession)
  const clearSession = useAuthStore((state) => state.clearSession)
  const setStatus = useAuthStore((state) => state.setStatus)

  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    let isMounted = true

    const currentStatus = useAuthStore.getState().status
    if (currentStatus === 'authenticated') {
      setInitialized(true)
      return
    }

    const bootstrap = async () => {
      try {
        setStatus('loading')
        const session = await authService.getSession()
        if (!isMounted) return
        setSession(session)
      } catch (error) {
        if (!isMounted) return
        clearSession()
      } finally {
        if (!isMounted) return
        setInitialized(true)
      }
    }

    void bootstrap()

    return () => {
      isMounted = false
    }
  }, [setSession, clearSession, setStatus])

  const login = useCallback(
    async (credentials: LoginCredentials) => {
      try {
        const session = await authService.login(credentials)
        setSession(session)
        toast.success(`Welcome back, ${session.user.name}!`)
      } catch (error) {
        const message = getErrorMessage(error, 'Invalid email or password.')
        toast.error(message)
        throw new Error(message, { cause: error })
      }
    },
    [setSession],
  )

  const signup = useCallback(
    async (payload: SignupPayload) => {
      try {
        const session = await authService.signup(payload)
        setSession(session)
        toast.success(`Account created for ${session.user.name}.`)
      } catch (error) {
        const message = getErrorMessage(error, 'Unable to create your account.')
        toast.error(message)
        throw new Error(message, { cause: error })
      }
    },
    [setSession],
  )

  const logout = useCallback(async () => {
    try {
      await authService.logout()
      toast.success('You have been signed out.')
    } catch (error) {
      const message = getErrorMessage(error, 'We were unable to sign you out cleanly.')
      toast.error(message)
    } finally {
      clearSession()
    }
  }, [clearSession])

  const requestPasswordReset = useCallback(async (payload: PasswordResetPayload) => {
    try {
      const { message } = await authService.requestPasswordReset(payload)
      const finalMessage = message ?? 'If an account exists for that email, you will receive reset instructions shortly.'
      toast.success(finalMessage)
      return message
    } catch (error) {
      const message = getErrorMessage(error, 'Unable to process your password reset request.')
      toast.error(message)
      throw new Error(message, { cause: error })
    }
  }, [])

  const updateProfile = useCallback(
    async (payload: ProfileUpdatePayload) => {
      try {
        const session = await authService.updateProfile(payload)
        setSession(session)
        toast.success('Profile details updated.')
      } catch (error) {
        const message = getErrorMessage(error, 'Unable to update your profile details.')
        toast.error(message)
        throw new Error(message, { cause: error })
      }
    },
    [setSession],
  )

  const changePassword = useCallback(async (payload: PasswordChangePayload) => {
    try {
      const { message } = await authService.changePassword(payload)
      toast.success(message ?? 'Password updated successfully.')
    } catch (error) {
      const message = getErrorMessage(error, 'Unable to update your password.')
      toast.error(message)
      throw new Error(message, { cause: error })
    }
  }, [])

  const refreshSession = useCallback(async () => {
    try {
      const session = await authService.refreshSession()
      setSession(session)
    } catch (error) {
      clearSession()
      throw error
    }
  }, [setSession, clearSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      csrfToken,
      isAuthenticated: status === 'authenticated',
      hasInitialized: initialized,
      login,
      signup,
      logout,
      requestPasswordReset,
      updateProfile,
      changePassword,
      refreshSession,
    }),
    [user, status, csrfToken, initialized, login, signup, logout, requestPasswordReset, updateProfile, changePassword, refreshSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }

  return context
}
