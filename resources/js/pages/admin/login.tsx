import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Link, router } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError } from '@/lib/api'
import { login, logout, submitSignInCode, type Me } from '@/lib/auth/api'
import { applyServerErrors, withFieldMessage } from '@/lib/auth/form-errors'
import { safeAdminRedirect } from '@/lib/auth/redirect'
import { isAdmin } from '@/lib/auth/roles'
import { loginSchema, type LoginValues } from '@/lib/auth/schemas'
import { switchUser } from '@/lib/auth/session'

/** The code a super admin enters after the password. A sign-in that took too long starts again at the password. */
function CodeStep({ onSignedIn, onExpired }: { onSignedIn: (me: Me) => Promise<void>; onExpired: (error: ApiError) => void }) {
  usePageTitle('Enter your code')
  const [code, setCode] = useState('')
  const mutation = useMutation({
    mutationFn: async () => onSignedIn(await submitSignInCode(code)),
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'SIGN_IN_EXPIRED') onExpired(error)
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    mutation.mutate()
  }
  const error = mutation.error ? withFieldMessage(mutation.error) : null

  return (
    <AuthPage title="Enter your code" intro="Open the authenticator app on your phone and enter the 6-digit code for foreventsPh.">
      <form noValidate onSubmit={submit} className="grid gap-5">
        <FormAlert error={error?.status === 422 ? null : error} />
        <FormField
          id="code"
          label="Code"
          hint="No phone? Enter one of your recovery codes instead."
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={error?.status === 422 ? error.message : undefined}
        />
        <SubmitButton pending={mutation.isPending} label="Sign in" pendingLabel="Checking…" />
        <p className="text-sm text-muted-foreground">No phone and no recovery codes? The person who runs the server can turn this step off for your account.</p>
      </form>
    </AuthPage>
  )
}

/** Admin accounts are created with `php artisan app:create-admin`; there is no admin sign-up. */
export function AdminLoginPage() {
  usePageTitle('Admin sign in')
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  const [codeStep, setCodeStep] = useState(false)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const signedIn = async (me: Me) => {
    if (!isAdmin(me)) {
      await switchUser(queryClient, await logout().then(() => null, () => me))
      throw new ApiError({ message: 'This account does not have admin access.', status: 403, code: 'FORBIDDEN' })
    }
    await switchUser(queryClient, me)
    router.visit(safeAdminRedirect(params.get('redirect')), { replace: true })
  }

  const mutation = useMutation({
    mutationFn: async (values: LoginValues) => {
      const me = await login(values)
      if (me) await signedIn(me)
      else setCodeStep(true)
    },
    onError: (error) => setFormError(applyServerErrors(error, setError, ['email', 'password'])),
  })

  if (codeStep) return <CodeStep onSignedIn={signedIn} onExpired={(error) => { setFormError(error); setCodeStep(false) }} />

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
