import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'
import { SubmitButton } from '@/components/auth/submit-button'
import { TermsCheckbox } from '@/components/auth/terms-checkbox'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError } from '@/lib/api'
import { googleSignIn, meQueryKey, type GoogleSignInInput } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeCustomerRedirect } from '@/lib/auth/redirect'
import { consentSchema, type ConsentValues } from '@/lib/auth/schemas'

/** Customers sign in and sign up with Google only (ADR-0006). */
export function SignInPage() {
  usePageTitle('Sign in')
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  // Set when Google confirmed the person but no account exists yet.
  const [pending, setPending] = useState<{ credential: string; email: string } | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ConsentValues>({ resolver: zodResolver(consentSchema), defaultValues: { accept_terms: false } })

  const mutation = useMutation({
    mutationFn: (input: GoogleSignInInput) => googleSignIn({ ...input, account_type: 'customer' }),
    onSuccess: (me) => {
      queryClient.setQueryData(meQueryKey, me)
      void navigate(safeCustomerRedirect(params.get('redirect')), { replace: true })
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.code === 'REGISTRATION_REQUIRED' && !input.accept_terms) {
        const details = error.details as { email?: string } | null
        setPending({ credential: input.credential, email: details?.email ?? '' })
        return
      }
      setFormError(applyServerErrors(error, setError, ['accept_terms']))
    },
  })

  const onSubmit = handleSubmit((values) => {
    if (!pending) return
    setFormError(null)
    mutation.mutate({ credential: pending.credential, ...values })
  })

  if (pending) {
    return (
      <AuthPage title="Create your foreventsPh account" intro={<p>Signed in with Google as {pending.email}.</p>}>
        <form noValidate onSubmit={onSubmit} className="grid gap-5">
          <FormAlert error={formError} />
          <TermsCheckbox error={errors.accept_terms?.message} {...register('accept_terms')} />
          <SubmitButton pending={mutation.isPending} label="Create account" pendingLabel="Creating your account…" />
        </form>
      </AuthPage>
    )
  }

  return (
    <AuthPage
      title="Sign in to foreventsPh"
      intro={<p>Continue with Google. A free account is created the first time.</p>}
    >
      <div className="grid gap-5">
        <FormAlert error={formError} />
        <GoogleSignInButton
          onCredential={(credential) => {
            setFormError(null)
            mutation.mutate({ credential })
          }}
        />
        {mutation.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            Signing in…
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          Offer event services?{' '}
          <Link to="/supplier/login" className="font-semibold text-brand-strong underline underline-offset-4">
            Sign in as a supplier
          </Link>
        </p>
      </div>
    </AuthPage>
  )
}
