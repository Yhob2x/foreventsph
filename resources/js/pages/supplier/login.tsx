import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ImageIcon, MailOpenIcon, StoreFrontIcon, type DafynIcon } from 'dafyn'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { router } from '@inertiajs/react'
import { usePageUrl, useSearchParams } from '@/hooks/use-search-params'
import { HelpLink } from '@/components/help/help-link'
import { FormAlert } from '@/components/auth/form-alert'
import { SignInAlert } from '@/components/moderation/sign-in-alert'
import { FormField } from '@/components/auth/form-field'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'
import { SignInCard } from '@/components/auth/sign-in-card'
import { SubmitButton } from '@/components/auth/submit-button'
import { TermsCheckbox } from '@/components/auth/terms-checkbox'
import { WelcomeCard } from '@/components/auth/welcome-card'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError } from '@/lib/api'
import { googleSignIn, type GoogleSignInInput } from '@/lib/auth/api'
import { switchUser } from '@/lib/auth/session'
import { applyServerErrors } from '@/lib/auth/form-errors'
import { safeSupplierRedirect } from '@/lib/auth/redirect'
import { businessSchema, type BusinessValues } from '@/lib/auth/schemas'

const BENEFITS: [DafynIcon, string][] = [
  [StoreFrontIcon, 'Keep your services and prices up to date'],
  [ImageIcon, 'Show your latest work'],
  [MailOpenIcon, 'See and answer your inquiries'],
]

const FIELDS = ['business_name', 'accept_terms'] as const

/** Suppliers sign in and sign up with Google only (ADR-0004). */
export function SupplierLoginPage() {
  // Two addresses, one page: "List your business" links to /supplier/register, which first says what it is.
  const joining = usePageUrl().pathname === '/supplier/register'
  usePageTitle(joining ? 'List your business' : 'Supplier sign in')
  const { data: me } = useMe()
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
    <SignInCard
      title={joining ? 'List your business for free' : 'Sign in to your supplier account'}
      intro={joining ? 'Show your work to people planning events in Negros, and get their inquiries in Messenger.' : 'New here? A free supplier account is created the first time.'}
      benefits={joining ? undefined : BENEFITS}
      other={{ question: 'Planning an event?', label: 'Sign in as a customer', href: '/sign-in' }}
    >
      {joining && (
        <>
          <ListWithTitle title="What you get" items={['A profile with your photos, services and prices', 'A Verified badge, once we have checked proof that your business is real', 'A link and a picture to share with your customers']} />
          <ListWithTitle title="Have these ready" items={['The link of your Facebook Page or personal profile', 'A profile picture and a cover photo', 'Your services or packages, with a starting price']} />
          <p className="text-sm text-muted-foreground">After our checks customers can see your profile. {me?.roles.includes('customer') && !me.roles.includes('supplier') ? <>You are signed in as <span className="font-semibold break-words text-foreground">{me.email}</span>. Choose the same Google account below: your plans, saved work and inquiries stay, and your business is added to it.</> : 'Already have an account? Use the same button.'}</p>
        </>
      )}
      <SignInAlert error={formError} />
      <GoogleSignInButton onCredential={onCredential} />
      <HelpLink to="no-google" className="justify-self-center">I have no Google account</HelpLink>
      {mutation.isPending && (
        <p role="status" className="text-center text-sm text-muted-foreground">
          Signing in…
        </p>
      )}
    </SignInCard>
  )
}

function ListWithTitle({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h2 className="font-semibold">{title}</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        {items.map((item) => <li key={item}>{item}</li>)}
      </ul>
    </div>
  )
}

export default SupplierLoginPage
