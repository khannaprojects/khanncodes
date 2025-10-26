import { Loader2 } from 'lucide-react'

interface AuthLoaderProps {
  label?: string
}

export function AuthLoader({ label = 'Verifying your session…' }: AuthLoaderProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
      <div className="flex items-center gap-2 text-sm">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  )
}
