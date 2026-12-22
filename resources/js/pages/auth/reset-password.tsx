import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, router } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError } from '@/lib/api'
import { resetPassword } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { resetPasswordSchema, type ResetPasswordValues } from '@/lib/auth/schemas'

export function ResetPasswordPage() {
  usePageTitle('Choose a new password')
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const email = params.get('email') ?? ''
  const [formError, setFormError] = useState<ApiError | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', password_confirmation: '' },
  })

  const mutation = useMutation({
    mutationFn: (values: ResetPasswordValues) => resetPassword({ token, email, ...values }),
    onSuccess: () => router.visit('/supplier/login?reset=1', { replace: true }),
    onError: (error) => {
      const remaining = applyServerErrors(error, setError, ['password', 'password_confirmation'])
      // Token or email problems come back as 422 on fields the form does not show.
      setFormError(
        remaining && remaining.status === 422
          ? new ApiError({
              message: 'This reset link is invalid or has expired. Request a new one.',
              status: 422,
              code: remaining.code,
              requestId: remaining.requestId,
            })
          : remaining,
      )
    },
  })

  if (!token || !email) {
    return (
      <AuthPage title="This reset link is incomplete">
        <p>Open the link from your email again, or request a new one.</p>
        <Link href="/forgot-password" className="mt-6 inline-block text-brand-strong underline underline-offset-4">
          Request a new reset link
        </Link>
      </AuthPage>
    )
  }

  return (
    <AuthPage title="Choose a new password" intro={<p>For {email}</p>}>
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
          id="password"
          label="New password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <FormField
          id="password_confirmation"
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          error={errors.password_confirmation?.message}
          {...register('password_confirmation')}
        />
        <SubmitButton pending={mutation.isPending} label="Save new password" pendingLabel="Saving…" />
        {formError && (
          <Link href="/forgot-password" className="text-sm text-brand-strong underline underline-offset-4">
            Request a new reset link
          </Link>
        )}
      </form>
    </AuthPage>
  )
}

export default ResetPasswordPage
