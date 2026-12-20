import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'
import { SubmitButton } from '@/components/auth/submit-button'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError } from '@/lib/api'
import { googleSignIn, meQueryKey, type GoogleSignInInput } from '@/lib/auth/api'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeSupplierRedirect } from '@/lib/auth/redirect'
import { businessSchema, type BusinessValues } from '@/lib/auth/schemas'

const FIELDS = ['business_name', 'accept_terms'] as const

/** Suppliers sign in and sign up with Google only (ADR-0004). */
export function SupplierLoginPage() {
  usePageTitle('Supplier sign in')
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
  } = useForm<BusinessValues>({
    resolver: zodResolver(businessSchema),
    defaultValues: { business_name: '', accept_terms: false },
  })

  const mutation = useMutation({
    mutationFn: (input: GoogleSignInInput) => googleSignIn(input),
    onSuccess: (me) => {
      queryClient.setQueryData(meQueryKey, me)
      void navigate(safeSupplierRedirect(params.get('redirect')), { replace: true })
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.code === 'REGISTRATION_REQUIRED' && !input.business_name) {
        const details = error.details as { email?: string } | null
        setPending({ credential: input.credential, email: details?.email ?? '' })
        return
      }
      setFormError(applyServerErrors(error, setError, FIELDS))
    },
  })

  const onCredential = (credential: string) => {
    setFormError(null)
    mutation.mutate({ credential })
  }

  const onSubmit = handleSubmit((values) => {
    if (!pending) return
    setFormError(null)
    mutation.mutate({ credential: pending.credential, ...values })
  })

  if (pending) {
    return (
      <AuthPage
        title="List your business on foreventsPh"
        intro={<p>Signed in with Google as {pending.email}. You can build your profile and portfolio before it goes public.</p>}
      >
        <form noValidate onSubmit={onSubmit} className="grid gap-5">
          <FormAlert error={formError} />
          <FormField
            id="business_name"
            label="Business name"
            autoComplete="organization"
            hint="The name customers will see. You can change it later."
            error={errors.business_name?.message}
            {...register('business_name')}
          />
          <div className="grid gap-2">
            <div className="flex items-start gap-3">
              <input
                id="accept_terms"
                type="checkbox"
                className="mt-0.5 size-5 shrink-0 accent-primary"
                aria-invalid={errors.accept_terms ? true : undefined}
                aria-describedby={errors.accept_terms ? 'accept_terms-error' : undefined}
                {...register('accept_terms')}
              />
              <label htmlFor="accept_terms" className="text-sm leading-6">
                I agree to the{' '}
                <Link to="/terms" className="text-brand-strong underline underline-offset-4">
                  Terms of Use
                </Link>{' '}
                and the{' '}
                <Link to="/privacy" className="text-brand-strong underline underline-offset-4">
                  Privacy Notice
                </Link>
                .
              </label>
            </div>
            {errors.accept_terms && (
              <p id="accept_terms-error" className="text-sm text-destructive">
                {errors.accept_terms.message}
              </p>
            )}
          </div>
          <SubmitButton pending={mutation.isPending} label="Create supplier account" pendingLabel="Creating your account…" />
        </form>
      </AuthPage>
    )
  }

  return (
    <AuthPage
      title="Sign in to your supplier account"
      intro={<p>New or returning, continue with Google. A free supplier account is created the first time.</p>}
    >
      <div className="grid gap-5">
        <FormAlert error={formError} />
        <GoogleSignInButton onCredential={onCredential} />
        {mutation.isPending && (
          <p role="status" className="text-sm text-muted-foreground">
            Signing in…
          </p>
        )}
      </div>
    </AuthPage>
  )
}
