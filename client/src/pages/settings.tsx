import { Check } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { type Theme } from '@/store/theme-store'
import { useTheme } from '@/theme/theme-provider'

const themes: Theme[] = ['light', 'dark']

export function SettingsPage() {
  const { theme, setTheme } = useTheme()

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">Control your appearance and configure preferences for the workspace.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Toggle between light and dark themes. Your preference is saved locally.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <fieldset className="grid gap-2">
            <legend className="sr-only">Choose theme</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {themes.map((option) => {
                const isActive = option === theme
                return (
                  <Button
                    key={option}
                    type="button"
                    variant="outline"
                    onClick={() => setTheme(option)}
                    className={cn(
                      'h-auto justify-start gap-3 rounded-lg border px-4 py-3 text-left font-medium',
                      isActive ? 'border-primary bg-primary/10 text-primary-foreground shadow-sm dark:text-primary' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span className="flex-1 capitalize">{option}</span>
                    {isActive ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                  </Button>
                )
              })}
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Developer productivity</CardTitle>
          <CardDescription>Utilities to help you debug API requests and application state.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <ul className="list-disc space-y-2 pl-5">
            <li>Use the React Query Devtools (visible in development) to inspect cache state.</li>
            <li>The global toast system is available via the <code className="rounded bg-muted px-1 py-0.5">toast</code> helper.</li>
            <li>Need global state? Extend the Zustand stores located in <code className="rounded bg-muted px-1 py-0.5">src/store</code>.</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
