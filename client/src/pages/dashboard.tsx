import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Bell, CheckCircle2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { apiClient } from '@/lib/api-client'

const SAMPLE_DATA_FALLBACK = {
  status: 'offline',
  message: 'Connect your API to see live status updates.',
}

export function DashboardPage() {
  const { data, refetch, isFetching } = useQuery({
    queryKey: ['application-status'],
    queryFn: async () => {
      try {
        const response = await apiClient.get('/status')
        return response.data as { status: string; message?: string }
      } catch (error) {
        return SAMPLE_DATA_FALLBACK
      }
    },
    enabled: false,
    retry: 0,
  })

  const status = data ?? SAMPLE_DATA_FALLBACK

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">Welcome to your client dashboard</h1>
        <p className="text-muted-foreground">
          This scaffold bundles routing, state, theming, and API utilities so you can ship features faster.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => toast.success('Everything is wired up and ready!')}>
            Trigger success toast
            <CheckCircle2 className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.info('Remember to update your API base URL in .env files.')}
          >
            Remind me later
            <Bell className="ml-2 h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>API connectivity</CardTitle>
            <CardDescription>Configure <code className="rounded bg-muted px-1 py-0.5">VITE_API_BASE_URL</code> to point at your backend.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <span className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Status</span>
            <div className="flex items-center justify-between rounded-md border p-4">
              <div>
                <p className="text-lg font-semibold capitalize">{status.status}</p>
                <p className="text-sm text-muted-foreground">{status.message ?? SAMPLE_DATA_FALLBACK.message}</p>
              </div>
              <ArrowUpRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            </div>
          </CardContent>
          <CardFooter className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Run a quick check once your API is available.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {isFetching ? 'Checking…' : 'Check status'}
            </Button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Next steps</CardTitle>
            <CardDescription>Explore the layout, query, and theming primitives scaffolded for you.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <ul className="list-disc space-y-2 pl-5">
              <li>Use TanStack Query for data fetching with retry and caching.</li>
              <li>Manage local state with the included Zustand store helpers.</li>
              <li>Customize colors, typography, and components via Tailwind and shadcn-inspired primitives.</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
