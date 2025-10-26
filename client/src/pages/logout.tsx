import { useEffect } from 'react'

import { AuthLoader } from '@/components/auth/auth-loader'
import { useAuth } from '@/providers/auth-provider'

export function LogoutPage() {
  const { logout } = useAuth()

  useEffect(() => {
    void logout()
  }, [logout])

  return <AuthLoader label="Signing you out…" />
}
