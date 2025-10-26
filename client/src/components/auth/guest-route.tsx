import { type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from '@/providers/auth-provider'

import { AuthLoader } from './auth-loader'

interface GuestRouteProps {
  children?: ReactNode
}

export function GuestRoute({ children }: GuestRouteProps) {
  const { status, isAuthenticated, hasInitialized } = useAuth()
  const location = useLocation()

  if (!hasInitialized || status === 'idle' || status === 'loading') {
    return <AuthLoader />
  }

  if (isAuthenticated) {
    const state = location.state as { from?: { pathname?: string } } | undefined
    const redirectTo = state?.from?.pathname ?? '/'
    return <Navigate to={redirectTo} replace />
  }

  return children ?? <Outlet />
}
