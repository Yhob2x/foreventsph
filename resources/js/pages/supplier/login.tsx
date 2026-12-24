import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { router } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { SignInAlert } from '@/components/moderation/sign-in-alert'
import { FormField } from '@/components/auth/form-field'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'
import { SubmitButton } from '@/components/auth/submit-button'
import { TermsCheckbox } from '@/components/auth/terms-checkbox'
import { WelcomeCard } from '@/components/auth/welcome-card'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError } from '@/lib/api'
import { googleSignIn, type GoogleSignInInput } from '@/lib/auth/api'
import { switchUser } from '@/lib/auth/session'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeSupplierRedirect } from '@/lib/auth/redirect'
import { businessSchema, type BusinessValues } from '@/lib/auth/schemas'

const FIELDS = ['business_name', 'accept_terms'] as const

/** Suppliers sign in and sign up with Google only (ADR-0004). */
export function SupplierLoginPage() {
  usePageTitle('Supplier sign in')
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [formError, setFormError] = useState<ApiError | null>(null)
  // Set when Google confirmed the person but no account exists yet.
  const [pending, setPending] = useState<{ credential: string; name: string; email: string } | null>(null)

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
    onSuccess: async (me, input) => {
      await switchUser(queryClient, me)
      // A new account continues onboarding with the category step.
      const next = input.business_name ? '/supplier/welcome' : safeSupplierRedirect(params.get('redirect'))
      router.visit(next, { replace: true })
    },
    onError: (error, input) => {
      if (error instanceof ApiError && error.code === 'REGISTRATION_REQUIRED' && !input.business_name) {
        const details = error.details as { name?: string; email?: string } | null
        setPending({ credential: input.credential, name: details?.name ?? '', email: details?.email ?? '' })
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
      <WelcomeCard person={pending} intro="One more step: name your business to finish your supplier account.">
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
          <TermsCheckbox error={errors.accept_terms?.message} {...register('accept_terms')} />
          <div className="flex justify-end">
            <SubmitButton pending={mutation.isPending} label="Create account" pendingLabel="Creating your account…" />
          </div>
        </form>
      </WelcomeCard>
    )
  }

  return (
    <AuthPage
      title="Sign in to your supplier account"
      intro={<p>New or returning, continue with Google. A free supplier account is created the first time.</p>}
    >
      <div className="grid gap-5">
        <SignInAlert error={formError} />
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

export default SupplierLoginPage
