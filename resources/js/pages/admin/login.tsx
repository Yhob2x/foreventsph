import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { router } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError, toApiError } from '@/lib/api'
import { login, logout, meQueryKey, submitTwoFactorCode, type Me } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeAdminRedirect } from '@/lib/auth/redirect'
import { isAdmin } from '@/lib/auth/roles'
import { loginSchema, type LoginValues } from '@/lib/auth/schemas'

/** Admin accounts are created with `php artisan app:create-admin`; there is no admin sign-up. */
export function AdminLoginPage() {
  usePageTitle('Admin sign in')
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  const [codeStep, setCodeStep] = useState(false)
  const [code, setCode] = useState('')

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', remember: false },
  })

  async function finish(me: Me) {
    if (!isAdmin(me)) {
      await logout().catch(() => undefined)
      throw new ApiError({ message: 'This account does not have admin access.', status: 403, code: 'FORBIDDEN' })
    }
    queryClient.setQueryData(meQueryKey, me)
    router.visit(me.two_factor_setup_required ? '/admin/two-factor' : safeAdminRedirect(params.get('redirect')), { replace: true })
  }

  const mutation = useMutation({
    mutationFn: async (values: LoginValues) => {
      const result = await login(values)
      if ('two_factor_required' in result) {
        setCodeStep(true)
        return
      }
      await finish(result)
    },
    onError: (error) => {
      queryClient.setQueryData(meQueryKey, null)
      setFormError(applyServerErrors(error, setError, ['email', 'password']))
    },
  })

  const codeMutation = useMutation({
    mutationFn: async () => finish(await submitTwoFactorCode(code.trim())),
    onError: (error) => setFormError(toApiError(error)),
  })

  if (codeStep) {
    return (
      <AuthPage title="Two-factor sign-in">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            setFormError(null)
            codeMutation.mutate()
          }}
          className="grid gap-5"
        >
          <FormAlert error={formError} />
          <FormField
            id="two-factor-code"
            label="Authentication code"
            hint="Open your authenticator app and enter the 6-digit code for foreventsPh. Lost your phone? Enter one of your recovery codes."
            autoComplete="one-time-code"
            inputMode="text"
            autoFocus
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <SubmitButton pending={codeMutation.isPending} label="Verify and sign in" pendingLabel="Checking…" />
        </form>
      </AuthPage>
    )
  }

  return (
    <AuthPage title="foreventsPh admin sign in">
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
          autoComplete="username"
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
        <SubmitButton pending={mutation.isPending} label="Sign in" pendingLabel="Signing in…" />
      </form>
    </AuthPage>
  )
}

export default AdminLoginPage
