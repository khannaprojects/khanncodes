import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'

import { AuthLayout } from '@/components/auth/auth-layout'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/providers/auth-provider'

const passwordResetSchema = z.object({
  email: z.string().email('Enter a valid email address'),
})

type PasswordResetFormValues = z.infer<typeof passwordResetSchema>

export function PasswordResetPage() {
  const { requestPasswordReset } = useAuth()
  const [confirmation, setConfirmation] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setError,
  } = useForm<PasswordResetFormValues>({
    resolver: zodResolver(passwordResetSchema),
    defaultValues: {
      email: '',
    },
  })

  const onSubmit = async (values: PasswordResetFormValues) => {
    try {
      const message = await requestPasswordReset(values)
      setConfirmation(message ?? 'If your account exists, you will receive reset instructions shortly.')
      reset()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to submit your request. Please try again.'
      setError('root', { message, type: 'manual' })
      setConfirmation(null)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter the email associated with your account and we will send password reset instructions."
      footer={
        <p>
          Remembered your password?{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Return to sign in
          </Link>
        </p>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="space-y-2">
          <label htmlFor="email" className="text-sm font-medium">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            {...register('email')}
            aria-invalid={errors.email ? 'true' : 'false'}
          />
          {errors.email ? <p className="text-sm text-destructive" role="alert">{errors.email.message}</p> : null}
        </div>
        {errors.root?.message ? (
          <p className="text-sm text-destructive" role="alert">
            {errors.root.message}
          </p>
        ) : null}
        {confirmation ? <p className="text-sm text-muted-foreground">{confirmation}</p> : null}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Sending reset link…' : 'Send reset link'}
        </Button>
      </form>
    </AuthLayout>
  )
}
