import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError } from '@/lib/api'
import { login, logout, meQueryKey } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeAdminRedirect } from '@/lib/auth/redirect'
import { isAdmin } from '@/lib/auth/roles'
import { loginSchema, type LoginValues } from '@/lib/auth/schemas'

/** Admin accounts are created with `php artisan app:create-admin`; there is no admin sign-up. */
export function AdminLoginPage() {
  usePageTitle('Admin sign in')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)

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
    mutationFn: async (values: LoginValues) => {
      const me = await login(values)
      if (!isAdmin(me)) {
        await logout().catch(() => undefined)
        throw new ApiError({ message: 'This account does not have admin access.', status: 403, code: 'FORBIDDEN' })
      }
      return me
    },
    onSuccess: (me) => {
      queryClient.setQueryData(meQueryKey, me)
      void navigate(safeAdminRedirect(params.get('redirect')), { replace: true })
    },
    onError: (error) => {
      queryClient.setQueryData(meQueryKey, null)
      setFormError(applyServerErrors(error, setError, ['email', 'password']))
    },
  })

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
