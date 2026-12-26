import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from '@inertiajs/react'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import type { ApiError } from '@/lib/api'
import { requestPasswordReset } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/lib/auth/schemas'

export function ForgotPasswordPage() {
  usePageTitle('Reset your password')
  const [formError, setFormError] = useState<ApiError | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ForgotPasswordValues>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } })

  const mutation = useMutation({
    mutationFn: (values: ForgotPasswordValues) => requestPasswordReset(values.email),
    onError: (error) => setFormError(applyServerErrors(error, setError, ['email'])),
  })

  if (mutation.isSuccess) {
    return (
      <AuthPage title="Check your email">
        <p role="status">{mutation.data}</p>
        <p className="mt-4 text-sm text-muted-foreground">
          The link expires in 60 minutes. Didn&apos;t get it? Check your spam folder, or{' '}
          <button type="button" className="text-brand-strong underline underline-offset-4" onClick={() => mutation.reset()}>
            try again
          </button>
          .
        </p>
      </AuthPage>
    )
  }

  return (
    <AuthPage title="Reset your password" intro={<p>Enter your account email and we will send you a reset link.</p>}>
      <form
        noValidate
        onSubmit={handleSubmit((values) => {
          setFormError(null)
          mutation.mutate(values)
        })}
        className="grid gap-5"
      >
        <FormAlert error={formError} />
        <FormField
          id="email"
          label="Email address"
          type="email"
          autoComplete="email"
          inputMode="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <SubmitButton pending={mutation.isPending} label="Send reset link" pendingLabel="Sending…" />
        <Link href="/admin/login" className="inline-flex min-h-11 items-center text-sm text-brand-strong underline underline-offset-4">
          Back to sign in
        </Link>
      </form>
    </AuthPage>
  )
}

export default ForgotPasswordPage
