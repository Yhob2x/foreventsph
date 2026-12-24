import { Link, router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonForm } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { SIGN_OUT_FAILED, useSignOut } from '@/hooks/use-sign-out'
import { toApiError } from '@/lib/api'
import { acceptPlanInvite, eventPlanKeys, getPlanInvite, type PlanMemberRole } from '@/lib/event-plans'

const INVITE_TEXT: Record<PlanMemberRole, string> = {
  administrator: 'You can see and change everything in the plan, and invite or remove people.',
  editor: 'You can see everything in the plan and change the checklist, budget, suppliers and dates.',
  viewer: 'You can see the plan, without what was paid, quotations or notes on suppliers.',
}

/** An invite to someone's event plan (WP-6.1). Joining needs the Google account that was invited; the server checks it. */
export function EventPlanInvitePage({ token }: { token: string }) {
  usePageTitle('Plan invite')
  const client = useQueryClient()
  const me = useMe()
  const here = `/event-plans/invite/${token}`
  const invite = useQuery({ queryKey: eventPlanKeys.invite(token), queryFn: () => getPlanInvite(token), retry: false })
  const accept = useMutation({
    mutationFn: () => acceptPlanInvite(token),
    onSuccess: (plan) => {
      void client.invalidateQueries({ queryKey: eventPlanKeys.mine })
      router.visit(`/account/plans/${plan}`, { replace: true })
    },
  })
  // Opens this page again, signed out, for the same invite.
  const switchAccount = useSignOut(here)

  if (invite.isPending || me.isPending) return <AuthPage title="Plan invite"><SkeletonForm label="Loading your invite…" fields={1} /></AuthPage>
  const failed = invite.isError ? toApiError(invite.error) : null
  if (failed && failed.status !== 404) return <AuthPage title="Plan invite"><FormAlert error={failed} onRetry={() => void invite.refetch()} /></AuthPage>
  if (!invite.data) {
    return (
      <AuthPage title="This invite link no longer works">
        <p className="text-muted-foreground">It may have expired, been used already or been cancelled. Ask the plan's owner for a new link.</p>
        {me.data && <Link href="/account/plans" className="mt-4 inline-flex min-h-11 items-center underline">Go to my plans</Link>}
      </AuthPage>
    )
  }

  const { plan, owner_name, role, email_hint } = invite.data
  const error = accept.isError ? toApiError(accept.error) : null
  const busy = accept.isPending || accept.isSuccess || switchAccount.isPending
  return (
    <AuthPage
      title={`Join "${plan}"`}
      intro={<p>{owner_name ?? 'Someone'} invited you to their event plan. {INVITE_TEXT[role]}</p>}
    >
      <div className="grid gap-5">
        <p className="text-sm">This invite is for the Google account <span className="font-medium">{email_hint}</span>.</p>
        {/* The owner sees what is missing from a shared version, so say it before the person joins. */}
        <p className="text-sm text-muted-foreground">If you run a business on foreventsPh, it is left out when this plan is shared, and the owner can notice that.</p>
        {me.data ? <>
          <p className="text-sm break-words text-muted-foreground">Signed in as {me.data.email}.</p>
          <FormAlert error={error} />
          {switchAccount.isError && <p role="alert" className="text-sm text-destructive">{SIGN_OUT_FAILED}</p>}
          <Button type="button" size="lg" disabled={busy} onClick={() => accept.mutate()}>{accept.isPending || accept.isSuccess ? 'Joining…' : 'Join plan'}</Button>
          <Button type="button" variant="outline" size="lg" disabled={busy} onClick={() => switchAccount.mutate()}>{switchAccount.isPending ? 'Signing out…' : 'Use another account'}</Button>
        </> : <>
          <p className="text-sm text-muted-foreground">Sign in with that Google account to join. You come back here right after.</p>
          <Button asChild size="lg"><Link href={`/sign-in?redirect=${encodeURIComponent(here)}`}>Sign in to join</Link></Button>
        </>}
      </div>
    </AuthPage>
  )
}

export default EventPlanInvitePage
