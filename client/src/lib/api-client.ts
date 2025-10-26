import axios, {
  type AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios'
import { toast } from 'sonner'

import { useAuthStore } from '@/store/auth-store'

type RetryableConfig = InternalAxiosRequestConfig & { retryCount?: number }

const MAX_RETRY_ATTEMPTS = 3
const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504])
const RETRY_BASE_DELAY_MS = 500

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000/api'

const createApiClient = (): AxiosInstance => {
  const instance = axios.create({
    baseURL: API_BASE_URL,
    withCredentials: true,
    timeout: 15000,
  })

  instance.interceptors.request.use((config) => {
    const token = useAuthStore.getState().token

    if (token) {
      config.headers = config.headers ?? {}
      config.headers.Authorization = `Bearer ${token}`
    }

    return config
  })

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config as RetryableConfig | undefined
      const status = error.response?.status

      if (status === 401) {
        useAuthStore.getState().clearToken()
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

      if (typeof window !== 'undefined') {
        toast.error(message)
      }

      return Promise.reject(error)
    },
  )

  return instance
}

export const apiClient = createApiClient()
