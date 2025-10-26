import { type ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useAuth } from '@/providers/auth-provider'

import { AuthLoader } from './auth-loader'

interface ProtectedRouteProps {
  children?: ReactNode
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { status, isAuthenticated, hasInitialized } = useAuth()
  const location = useLocation()

  if (!hasInitialized || status === 'idle' || status === 'loading') {
    return <AuthLoader />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  return children ?? <Outlet />
}
