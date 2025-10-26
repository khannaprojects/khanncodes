import axios, {
  AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios'
import { toast } from 'sonner'

import type { AuthSession } from '@/store/auth-store'
import { useAuthStore } from '@/store/auth-store'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'

const MAX_RETRY_ATTEMPTS = 3
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504])
const RETRY_BASE_DELAY_MS = 500

export interface ApiRequestConfig<D = unknown> extends InternalAxiosRequestConfig<D> {
  retryCount?: number
  skipAuthRefresh?: boolean
  suppressGlobalError?: boolean
  _retry?: boolean
}

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
})

let refreshPromise: Promise<unknown> | null = null

const createApiClient = (): AxiosInstance => {
  const instance = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    timeout: 15000,
  })

  instance.interceptors.request.use((config: ApiRequestConfig) => {
    const csrfToken = useAuthStore.getState().csrfToken
    const headers = config.headers ?? {}

    headers['X-Requested-With'] = 'XMLHttpRequest'

    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken
    }

    config.headers = headers

    return config
  })

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config as ApiRequestConfig | undefined
      const status = error.response?.status

      if (status === 401 && config && !config.skipAuthRefresh) {
        try {
          await scheduleRefresh()
          if (config.headers) {
            delete config.headers.Authorization
          }
          return instance(config)
        } catch (refreshError) {
          useAuthStore.getState().clearSession()
          return Promise.reject(refreshError)
        }
      }

      if (!config) {
        if (typeof window !== 'undefined') {
          toast.error(error.message || 'Unexpected error occurred')
        }
        return Promise.reject(error)
      }

      const shouldRetry =
        (!error.response && error.code !== 'ECONNABORTED') ||
        (typeof status === 'number' && RETRYABLE_STATUS_CODES.has(status))

      config.retryCount = config.retryCount ?? 0

      if (shouldRetry && config.retryCount < MAX_RETRY_ATTEMPTS) {
        config.retryCount += 1
        const delay = RETRY_BASE_DELAY_MS * config.retryCount

        await new Promise((resolve) => setTimeout(resolve, delay))
        return instance(config)
      }

      const fallbackMessage = 'We were unable to complete your request. Please try again.'
      const message =
        (error.response?.data as { message?: string } | undefined)?.message ?? error.message ?? fallbackMessage

      if (typeof window !== 'undefined' && !config.suppressGlobalError) {
        toast.error(message)
      }

      return Promise.reject(error)
    },
  )

  return instance
}

async function scheduleRefresh() {
  if (!refreshPromise) {
    refreshPromise = refreshAuthSession().finally(() => {
      refreshPromise = null
    })
  }

  return refreshPromise
}

async function refreshAuthSession() {
  const store = useAuthStore.getState()
  const csrfToken = store.csrfToken

  try {
    const response = await refreshClient.post<AuthSession>('/auth/refresh', undefined, {
      headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined,
    })

    const session = response.data

    if (session?.user && session?.csrfToken) {
      store.setSession(session)
      return session
    }

    if (session?.csrfToken) {
      store.setCsrfToken(session.csrfToken)
      store.setStatus('authenticated')
      return session
    }

    if (store.user) {
      store.setStatus('authenticated')
    }

    return session
  } catch (refreshError) {
    store.clearSession()
    throw refreshError
  }
}

export const apiClient = createApiClient()
