import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRightIcon, ChevronRightIcon, PartyPopperIcon, StoreFrontIcon } from 'dafyn'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, router } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { HelpLink } from '@/components/help/help-link'
import { AuthPage } from '@/components/auth/auth-page'
import { AuthSplit } from '@/components/auth/auth-split'
import { FormAlert } from '@/components/auth/form-alert'
import { SignInAlert } from '@/components/moderation/sign-in-alert'
import { FormField } from '@/components/auth/form-field'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'
import { SubmitButton } from '@/components/auth/submit-button'
import { TermsCheckbox } from '@/components/auth/terms-checkbox'
import { WelcomeCard } from '@/components/auth/welcome-card'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError, toApiError } from '@/lib/api'
import { googleSignIn } from '@/lib/auth/api'
import { planInviteRedirect, safeCustomerRedirect } from '@/lib/auth/redirect'
import { switchUser } from '@/lib/auth/session'
import { businessSchema, consentSchema, type BusinessValues, type ConsentValues } from '@/lib/auth/schemas'

type Pending = { credential: string; name: string; email: string }
type Step = 'account' | 'role' | 'business'

/**
 * Customers sign in and sign up with Google only (ADR-0006). First sign-in: confirm the account,
 * say whether you are planning an event, run an event business, or both, then pick topics.
 */
export function SignInPage() {
  usePageTitle('Sign in')
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<Pending | null>(null)
  const [step, setStep] = useState<Step>('account')
  const [both, setBoth] = useState(false)

  // Returning users go straight back; new users start onboarding.
  const signIn = useMutation({
    mutationFn: (credential: string) => googleSignIn({ credential, account_type: 'customer' }),
    onSuccess: async (me) => {
      await switchUser(queryClient, me)
      router.visit(safeCustomerRedirect(params.get('redirect')), { replace: true })
    },
    onError: (error, credential) => {
      if (error instanceof ApiError && error.code === 'REGISTRATION_REQUIRED') {
        const details = error.details as { name?: string; email?: string } | null
        setPending({ credential, name: details?.name ?? '', email: details?.email ?? '' })
      }
    },
  })

  const createCustomer = useMutation({
    mutationFn: (credential: string) => googleSignIn({ credential, account_type: 'customer', accept_terms: true }),
    onSuccess: async (me) => {
      await switchUser(queryClient, me)
      // Keep where they came from (e.g. a Save tap) so onboarding ends there.
      const redirect = params.get('redirect')
      router.visit(`/topics?welcome=1${redirect ? `&redirect=${encodeURIComponent(redirect)}` : ''}`, { replace: true })
    },
  })

  const createSupplier = useMutation({
    mutationFn: async ({ credential, business_name }: { credential: string; business_name: string }) => {
      const me = await googleSignIn({ credential, account_type: 'supplier', business_name, accept_terms: true })
      // "Both": the same Google sign-in also adds the customer role (REQ-M15-03).
      return both ? googleSignIn({ credential, account_type: 'customer' }) : me
    },
    onSuccess: async (me) => {
      await switchUser(queryClient, me)
      const invite = planInviteRedirect(params.get('redirect'))
      router.visit(`/supplier/welcome${invite ? `?redirect=${encodeURIComponent(invite)}` : ''}`, { replace: true })
    },
  })

  if (!pending) {
    const error = signIn.error instanceof ApiError && signIn.error.code === 'REGISTRATION_REQUIRED' ? null : signIn.error
    return (
      <AuthSplit>
        <AuthPage title="Sign in to foreventsPh" intro={<p>Continue with Google. A free account is created the first time.</p>}>
          <div className="grid gap-5">
            <SignInAlert error={error ? toApiError(error) : null} />
            <GoogleSignInButton onCredential={(credential) => signIn.mutate(credential)} />
            {signIn.isPending && (
              <p role="status" className="text-sm text-muted-foreground">
                Signing in…
              </p>
            )}
            <HelpLink to="no-google" className="justify-self-start">I have no Google account</HelpLink>
            <div className="flex items-center gap-4 border-t border-border pt-6">
              <StoreFrontIcon aria-hidden="true" className="size-7 shrink-0 text-brand-strong" />
              <div>
                <p className="text-sm text-muted-foreground">Offer event services?</p>
                <Link href="/supplier/login" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand-strong hover:underline">
                  Sign in as a supplier <ArrowRightIcon aria-hidden="true" className="size-4" />
                </Link>
              </div>
            </div>
          </div>
        </AuthPage>
      </AuthSplit>
    )
  }

  if (step === 'account') return <AccountStep pending={pending} onDone={() => setStep('role')} />

  if (step === 'role') {
    return (
      <RoleStep
        name={pending.name}
        error={createCustomer.error}
        busy={createCustomer.isPending}
        onPlanner={() => createCustomer.mutate(pending.credential)}
        onSupplier={(alsoPlanner) => {
          setBoth(alsoPlanner)
          setStep('business')
        }}
      />
    )
  }

  return (
    <BusinessStep
      pending={pending}
      error={createSupplier.error}
      busy={createSupplier.isPending}
      onBack={() => { createSupplier.reset(); setStep('role') }}
      onSubmit={(business_name) => createSupplier.mutate({ credential: pending.credential, business_name })}
    />
  )
}

function AccountStep({ pending, onDone }: { pending: Pending; onDone: () => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ConsentValues>({ resolver: zodResolver(consentSchema), defaultValues: { accept_terms: false } })

  return (
    <WelcomeCard person={pending} intro="Confirm a few details to finish your account.">
      <form noValidate onSubmit={handleSubmit(onDone)} className="grid gap-5">
        <TermsCheckbox error={errors.accept_terms?.message} {...register('accept_terms')} />
        <div className="flex justify-end">
          <SubmitButton pending={false} label="Create account" pendingLabel="" />
        </div>
      </form>
    </WelcomeCard>
  )
}

const roleCard =
  'flex h-full w-full flex-col items-center gap-4 rounded-xl border border-border bg-white px-6 py-10 text-center hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50'

function RoleStep({
  name,
  error,
  busy,
  onPlanner,
  onSupplier,
}: {
  name: string
  error: unknown
  busy: boolean
  onPlanner: () => void
  onSupplier: (alsoPlanner: boolean) => void
}) {
  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-12 sm:py-20">
      <h1 className="text-center text-3xl font-bold tracking-tight sm:text-4xl">Welcome{name ? `, ${name.split(' ')[0]}` : ''}!</h1>
      <p className="mx-auto mt-3 max-w-xl text-center text-lg text-muted-foreground">
        How will you use foreventsPh? This sets up your account the right way.
      </p>
      <div className="mt-6">
        <FormAlert error={error ? toApiError(error) : null} />
      </div>
      <ul className="mt-6 grid gap-5 sm:grid-cols-2">
        <li>
          <button type="button" className={roleCard} disabled={busy} onClick={onPlanner}>
            <PartyPopperIcon aria-hidden="true" className="size-12 text-brand-strong" />
            <span className="inline-flex items-center gap-1 text-xl font-semibold">
              I’m planning an event <ChevronRightIcon aria-hidden="true" className="size-5 text-brand-strong" />
            </span>
            <span className="text-muted-foreground">Find suppliers, browse their real work, and send inquiries.</span>
          </button>
        </li>
        <li>
          <button type="button" className={roleCard} disabled={busy} onClick={() => onSupplier(false)}>
            <StoreFrontIcon aria-hidden="true" className="size-12 text-brand-strong" />
            <span className="inline-flex items-center gap-1 text-xl font-semibold">
              I run an event business <ChevronRightIcon aria-hidden="true" className="size-5 text-brand-strong" />
            </span>
            <span className="text-muted-foreground">Show your work, get found, and receive inquiries.</span>
          </button>
        </li>
      </ul>
      <p className="mt-8 text-center">
        <button
          type="button"
          disabled={busy}
          onClick={() => onSupplier(true)}
          className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand-strong hover:underline"
        >
          I’ll do both <ChevronRightIcon aria-hidden="true" className="size-4" />
        </button>
      </p>
      {busy && (
        <p role="status" className="mt-4 text-center text-muted-foreground">
          Creating your account…
        </p>
      )}
    </section>
  )
}

function BusinessStep({
  pending,
  error,
  busy,
  onBack,
  onSubmit,
}: {
  pending: Pending
  error: unknown
  busy: boolean
  onBack: () => void
  onSubmit: (businessName: string) => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<BusinessValues>({
    resolver: zodResolver(businessSchema),
    // Terms were accepted on the first step.
    defaultValues: { business_name: '', accept_terms: true },
  })

  return (
    <WelcomeCard person={pending} intro="Name your business to finish your supplier account.">
      <form noValidate onSubmit={handleSubmit((values) => onSubmit(values.business_name))} className="grid gap-5">
        <FormAlert error={error ? toApiError(error) : null} />
        <FormField
          id="business_name"
          label="Business name"
          autoComplete="organization"
          hint="The name customers will see. You can change it later."
          error={errors.business_name?.message}
          {...register('business_name')}
        />
        <div className="flex items-center justify-between">
          <button type="button" disabled={busy} onClick={onBack} className="min-h-11 font-semibold text-brand-strong hover:underline">Back</button>
          <SubmitButton pending={busy} label="Continue" pendingLabel="Creating your account…" />
        </div>
      </form>
    </WelcomeCard>
  )
}

export default SignInPage
