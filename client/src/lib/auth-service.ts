import { apiClient } from '@/lib/api-client'
import type { ApiRequestConfig } from '@/lib/api-client'
import type { AuthSession } from '@/store/auth-store'

type SessionResponse = AuthSession

type MessageResponse = {
  message: string
}

export interface LoginCredentials {
  email: string
  password: string
}

export interface SignupPayload {
  name: string
  email: string
  password: string
}

export interface ProfileUpdatePayload {
  name: string
}

export interface PasswordChangePayload {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export interface PasswordResetPayload {
  email: string
}

const withDefaults = (config?: ApiRequestConfig) =>
  ({
    withCredentials: true,
    headers: {
      'Content-Type': 'application/json',
      ...(config?.headers ?? {}),
    },
    ...config,
  }) as ApiRequestConfig

export const authService = {
  async signup(payload: SignupPayload): Promise<SessionResponse> {
    const { data } = await apiClient.post<SessionResponse>('/auth/signup', payload, withDefaults({
      skipAuthRefresh: true,
      suppressGlobalError: true,
    }))

    return data
  },

  async login(credentials: LoginCredentials): Promise<SessionResponse> {
    const { data } = await apiClient.post<SessionResponse>('/auth/login', credentials, withDefaults({
      skipAuthRefresh: true,
      suppressGlobalError: true,
    }))

    return data
  },

  async logout(): Promise<void> {
    await apiClient.post('/auth/logout', undefined, withDefaults({
      skipAuthRefresh: true,
      suppressGlobalError: true,
    }))
  },

  async getSession(): Promise<SessionResponse> {
    const { data } = await apiClient.get<SessionResponse>('/auth/session', withDefaults({
      skipAuthRefresh: true,
      suppressGlobalError: true,
    }))

    return data
  },

  async refreshSession(): Promise<SessionResponse> {
    const { data } = await apiClient.post<SessionResponse>('/auth/refresh', undefined, withDefaults({
      skipAuthRefresh: true,
      suppressGlobalError: true,
    }))

    return data
  },

  async requestPasswordReset(payload: PasswordResetPayload): Promise<MessageResponse> {
    const { data } = await apiClient.post<MessageResponse>('/auth/password/reset', payload, withDefaults({
      suppressGlobalError: true,
    }))

    return data
  },

  async updateProfile(payload: ProfileUpdatePayload): Promise<SessionResponse> {
    const { data } = await apiClient.patch<SessionResponse>('/auth/profile', payload, withDefaults({
      suppressGlobalError: true,
    }))

    return data
  },

  async changePassword(payload: PasswordChangePayload): Promise<MessageResponse> {
    const { data } = await apiClient.patch<MessageResponse>('/auth/password', payload, withDefaults({
      suppressGlobalError: true,
    }))

    return data
  },
}
