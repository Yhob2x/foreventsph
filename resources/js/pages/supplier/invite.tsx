import { router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { SignInAlert } from '@/components/moderation/sign-in-alert'
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button'
import { TermsCheckbox } from '@/components/auth/terms-checkbox'
import { SkeletonForm } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { SIGN_OUT_FAILED, useSignOut } from '@/hooks/use-sign-out'
import { ApiError, toApiError } from '@/lib/api'
import { googleSignIn, meQueryKey, type Me } from '@/lib/auth/api'
import { switchUser } from '@/lib/auth/session'
import { acceptInvite, fetchInvite } from '@/lib/supplier/team-api'

const needsAccount = (error: unknown) => error instanceof ApiError && error.code === 'REGISTRATION_REQUIRED'

/**
 * A team invite link (audit R13). Guests sign in with Google here: an existing supplier or customer
 * account signs straight in; a new person agrees to the terms and gets a plain account. Joining
 * then needs the Google account whose email was invited (checked by the server).
 */
export function SupplierInvitePage({ token }: { token: string }) {
  usePageTitle('Team invite')
  const queryClient = useQueryClient()
  const me = useMe()
  const invite = useQuery({ queryKey: ['supplier-invite', token], queryFn: () => fetchInvite(token), retry: false })
  const [newAccount, setNewAccount] = useState<string | null>(null)
  const [terms, setTerms] = useState(false)

  const signedIn = (user: Me) => switchUser(queryClient, user)
  // Supplier sign-in first so a supplier does not also become a customer; other accounts sign in as customers.
  const signIn = useMutation({
    mutationFn: async (credential: string) => {
      try {
        return await googleSignIn({ credential })
      } catch (error) {
        if (!needsAccount(error)) throw error
        return await googleSignIn({ credential, account_type: 'customer' })
      }
    },
    onSuccess: signedIn,
    onError: (error, credential) => { if (needsAccount(error)) setNewAccount(credential) },
  })
  const create = useMutation({
    mutationFn: (credential: string) => googleSignIn({ credential, account_type: 'customer', accept_terms: true }),
    onSuccess: (user) => { setNewAccount(null); return signedIn(user) },
  })
  const accept = useMutation({
    mutationFn: () => acceptInvite(token),
    onSuccess: async ({ business }) => {
      await queryClient.invalidateQueries({ queryKey: meQueryKey })
      router.visit(`/supplier/${business.slug}/team`, { replace: true })
    },
  })

  // Opens this page again: signed out, it shows the Google button for the same invite.
  const switchAccount = useSignOut(`/supplier/invite/${token}`)

  if (invite.isPending || me.isPending) {
    return <AuthPage title="Team invite"><SkeletonForm label="Loading your invite…" fields={1} /></AuthPage>
  }
  const failed = invite.isError ? toApiError(invite.error) : null
  if (failed && failed.status !== 404) {
    return <AuthPage title="Team invite"><FormAlert error={failed} onRetry={() => void invite.refetch()} /></AuthPage>
  }
  if (!invite.data?.usable) {
    return (
      <AuthPage title="This invite link no longer works">
        <p className="text-muted-foreground">It may have expired, been used already or been cancelled. Ask the business owner for a new link.</p>
      </AuthPage>
    )
  }

  const { business, email_hint } = invite.data
  const signInError = signIn.error && !needsAccount(signIn.error) ? toApiError(signIn.error) : null

  return (
    <AuthPage
      title={`Join ${business}`}
      intro={<p>You are invited as an editor: you can update the profile, photos, services, Promo Studio, inquiries and leads. Only the owner changes the name and contact details and handles billing and the team.</p>}
    >
      <div className="grid gap-5">
        <p className="text-sm">This invite is for the Google account <span className="font-medium">{email_hint}</span>.</p>
        {me.data ? (
          <>
            <p className="text-sm text-muted-foreground">Signed in as {me.data.email}.</p>
            <FormAlert error={accept.isError ? toApiError(accept.error) : null} />
            {switchAccount.isError && <p role="alert" className="text-sm text-destructive">{SIGN_OUT_FAILED}</p>}
            <Button type="button" size="lg" disabled={accept.isPending || switchAccount.isPending} onClick={() => accept.mutate()}>
              {accept.isPending ? 'Joining…' : `Join ${business}`}
            </Button>
            <Button type="button" variant="outline" size="lg" disabled={accept.isPending || switchAccount.isPending} onClick={() => switchAccount.mutate()}>
              {switchAccount.isPending ? 'Signing out…' : 'Use another account'}
            </Button>
          </>
        ) : newAccount ? (
          <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (terms) create.mutate(newAccount) }}>
            <p className="text-sm">This Google account is new to foreventsPh. Agree to the terms to create your account, then join.</p>
            <TermsCheckbox checked={terms} onChange={(e) => setTerms(e.target.checked)} />
            <FormAlert error={create.isError ? toApiError(create.error) : null} />
            <Button type="submit" size="lg" disabled={!terms || create.isPending}>{create.isPending ? 'Creating your account…' : 'Create account'}</Button>
          </form>
        ) : (
          <>
            <SignInAlert error={signInError} />
            <GoogleSignInButton onCredential={(credential) => signIn.mutate(credential)} />
            {signIn.isPending && <p role="status" className="text-sm text-muted-foreground">Signing in…</p>}
          </>
        )}
      </div>
    </AuthPage>
  )
}

export default SupplierInvitePage
