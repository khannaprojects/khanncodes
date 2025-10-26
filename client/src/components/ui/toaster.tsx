import { Toaster } from 'sonner'
import { useThemeStore } from '@/store/theme-store'

export function AppToaster() {
  const theme = useThemeStore((state) => state.theme)

  return (
    <Toaster
      position="top-right"
      theme={theme === 'dark' ? 'dark' : 'light'}
      toastOptions={{
        classNames: {
          toast: 'rounded-lg border bg-card text-card-foreground shadow-lg focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
          actionButton: 'bg-primary text-primary-foreground hover:bg-primary/90',
          cancelButton: 'bg-muted text-muted-foreground hover:bg-muted/80',
        },
      }}
      richColors
      duration={4000}
      closeButton
    />
  )
}
