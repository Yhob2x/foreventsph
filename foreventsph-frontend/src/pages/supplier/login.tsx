import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import type { ApiError } from '@/lib/api'
import { login, meQueryKey } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeSupplierRedirect } from '@/lib/auth/redirect'
import { loginSchema, type LoginValues } from '@/lib/auth/schemas'

const FIELDS = ['email', 'password'] as const

export function SupplierLoginPage() {
  usePageTitle('Supplier sign in')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  const passwordWasReset = params.get('reset') === '1'

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: false },
  })

  const mutation = useMutation({
    mutationFn: (values: LoginValues) => login(values),
    onSuccess: (me) => {
      queryClient.setQueryData(meQueryKey, me)
      void navigate(safeSupplierRedirect(params.get('redirect')), { replace: true })
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, FIELDS)),
  })

  const onSubmit = handleSubmit((values) => {
    setFormError(null)
    mutation.mutate(values)
  })

  return (
    <AuthPage title="Sign in to your supplier account">
      <form noValidate onSubmit={onSubmit} className="grid gap-5">
        {passwordWasReset && (
          <p role="status" className="rounded-md border border-border bg-muted px-4 py-3 text-sm">
            Your password was changed. Sign in with your new password.
          </p>
        )}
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
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <div className="flex items-center justify-between gap-4">
          <label htmlFor="remember" className="flex min-h-11 items-center gap-3 text-sm">
            <input id="remember" type="checkbox" className="size-5 accent-primary" {...register('remember')} />
            Keep me signed in
          </label>
          <Link to="/forgot-password" className="text-sm text-brand-strong underline underline-offset-4">
            Forgot password?
          </Link>
        </div>

        <SubmitButton pending={mutation.isPending} label="Sign in" pendingLabel="Signing in…" />

        <p className="text-sm text-muted-foreground">
          New to foreventsPh?{' '}
          <Link to="/supplier/register" className="text-brand-strong underline underline-offset-4">
            List your business
          </Link>
        </p>
      </form>
    </AuthPage>
  )
}
