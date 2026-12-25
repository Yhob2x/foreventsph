import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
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
import { login, logout } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeAdminRedirect } from '@/lib/auth/redirect'
import { isAdmin } from '@/lib/auth/roles'
import { loginSchema, type LoginValues } from '@/lib/auth/schemas'
import { switchUser } from '@/lib/auth/session'

/** Admin accounts are created with `php artisan app:create-admin`; there is no admin sign-up. */
export function AdminLoginPage() {
  usePageTitle('Admin sign in')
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
    defaultValues: { email: '', password: '' },
  })

  const mutation = useMutation({
    mutationFn: async (values: LoginValues) => {
      const me = await login(values)
      if (!isAdmin(me)) {
        await switchUser(queryClient, await logout().then(() => null, () => me))
        throw new ApiError({ message: 'This account does not have admin access.', status: 403, code: 'FORBIDDEN' })
      }
      await switchUser(queryClient, me)
      router.visit(safeAdminRedirect(params.get('redirect')), { replace: true })
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, ['email', 'password'])),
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
        {params.get('reset') === '1' && <p role="status">Your password was changed. Sign in with the new one.</p>}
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
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center justify-self-start text-sm text-brand-strong underline underline-offset-4">
          Forgot password?
        </Link>
      </form>
    </AuthPage>
  )
}

export default AdminLoginPage
