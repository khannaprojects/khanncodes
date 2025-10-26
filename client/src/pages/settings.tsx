import { zodResolver } from '@hookform/resolvers/zod'
import { Check } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { useAuth } from '@/providers/auth-provider'
import { type Theme } from '@/store/theme-store'
import { useTheme } from '@/theme/theme-provider'

const themes: Theme[] = ['light', 'dark']

const profileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters long'),
})

const passwordSchema = z
  .object({
    currentPassword: z.string().min(8, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters long'),
    confirmPassword: z.string().min(8, 'Confirm your new password'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords must match',
  })

type ProfileFormValues = z.infer<typeof profileSchema>
type PasswordFormValues = z.infer<typeof passwordSchema>

export function SettingsPage() {
  const { theme, setTheme } = useTheme()
  const { user, updateProfile, changePassword } = useAuth()

  const {
    register: registerProfile,
    handleSubmit: handleSubmitProfile,
    formState: { errors: profileErrors, isSubmitting: profileSubmitting },
    reset: resetProfile,
    setError: setProfileError,
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name ?? '',
    },
  })

  const {
    register: registerPassword,
    handleSubmit: handleSubmitPassword,
    formState: { errors: passwordErrors, isSubmitting: passwordSubmitting },
    reset: resetPassword,
    setError: setPasswordError,
  } = useForm<PasswordFormValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  useEffect(() => {
    if (user?.name) {
      resetProfile({ name: user.name })
    }
  }, [user?.name, resetProfile])

  const onSubmitProfile = handleSubmitProfile(async (values) => {
    try {
      await updateProfile({ name: values.name })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update your profile.'
      setProfileError('root', { message, type: 'manual' })
    }
  })

  const onSubmitPassword = handleSubmitPassword(async (values) => {
    try {
      await changePassword(values)
      resetPassword({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update your password.'
      setPasswordError('root', { message, type: 'manual' })
    }
  })

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Account settings</h1>
        <p className="text-muted-foreground">Manage your profile information, password, and application preferences.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile details</CardTitle>
          <CardDescription>Update the name associated with your workspace account. Your email is read only.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmitProfile} noValidate>
            <div className="space-y-2">
              <label htmlFor="name" className="text-sm font-medium">
                Full name
              </label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                {...registerProfile('name')}
                aria-invalid={profileErrors.name ? 'true' : 'false'}
              />
              {profileErrors.name ? (
                <p className="text-sm text-destructive" role="alert">
                  {profileErrors.name.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                value={user?.email ?? ''}
                readOnly
                className="w-full cursor-not-allowed rounded-md border border-dashed border-input bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
              />
            </div>
            {profileErrors.root?.message ? (
              <p className="text-sm text-destructive" role="alert">
                {profileErrors.root.message}
              </p>
            ) : null}
            <Button type="submit" disabled={profileSubmitting}>
              {profileSubmitting ? 'Saving…' : 'Save changes'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>Use a strong password that you don&apos;t reuse elsewhere.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={onSubmitPassword} noValidate>
            <div className="space-y-2">
              <label htmlFor="currentPassword" className="text-sm font-medium">
                Current password
              </label>
              <input
                id="currentPassword"
                type="password"
                autoComplete="current-password"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                {...registerPassword('currentPassword')}
                aria-invalid={passwordErrors.currentPassword ? 'true' : 'false'}
              />
              {passwordErrors.currentPassword ? (
                <p className="text-sm text-destructive" role="alert">
                  {passwordErrors.currentPassword.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <label htmlFor="newPassword" className="text-sm font-medium">
                New password
              </label>
              <input
                id="newPassword"
                type="password"
                autoComplete="new-password"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                {...registerPassword('newPassword')}
                aria-invalid={passwordErrors.newPassword ? 'true' : 'false'}
              />
              {passwordErrors.newPassword ? (
                <p className="text-sm text-destructive" role="alert">
                  {passwordErrors.newPassword.message}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <label htmlFor="confirmPassword" className="text-sm font-medium">
                Confirm new password
              </label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                {...registerPassword('confirmPassword')}
                aria-invalid={passwordErrors.confirmPassword ? 'true' : 'false'}
              />
              {passwordErrors.confirmPassword ? (
                <p className="text-sm text-destructive" role="alert">
                  {passwordErrors.confirmPassword.message}
                </p>
              ) : null}
            </div>
            {passwordErrors.root?.message ? (
              <p className="text-sm text-destructive" role="alert">
                {passwordErrors.root.message}
              </p>
            ) : null}
            <Button type="submit" disabled={passwordSubmitting}>
              {passwordSubmitting ? 'Updating password…' : 'Update password'}
            </Button>
          </form>
        </CardContent>
      </Card>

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
                      isActive
                        ? 'border-primary bg-primary/10 text-primary-foreground shadow-sm dark:text-primary'
                        : 'text-muted-foreground hover:text-foreground',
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
