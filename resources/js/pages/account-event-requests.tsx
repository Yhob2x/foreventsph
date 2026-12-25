import { Link } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { AccountLayout } from '@/components/public/account-layout'
import { EventRequestItem } from '@/components/public/event-request-item'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { cancelEventRequest, listMyEventRequests, myEventRequestsKey } from '@/lib/public/event-requests'
import { SkeletonRows, Updating } from '@/components/skeletons'

/** The signed-in customer's event requests, newest first (WP-2.5). `contactConsent` is the current share wording (WP-3.4). */
export function AccountEventRequestsPage({ contactConsent }: { contactConsent?: string | null }) {
  usePageTitle('Your event requests')
  const { data: me, isPending } = useMe()
  const client = useQueryClient()
  const [page, setPage] = useState(1)
  const [cancelling, setCancelling] = useState<string | null>(null)
  const isCustomer = !!me?.roles.includes('customer')
  const requests = useQuery({
    queryKey: [...myEventRequestsKey, page],
    queryFn: () => listMyEventRequests(page),
    enabled: isCustomer,
    placeholderData: keepPreviousData,
  })
  const cancel = useMutation({
    mutationFn: cancelEventRequest,
    onSettled: () => void client.invalidateQueries({ queryKey: myEventRequestsKey }),
  })

  if (!me && !isPending) return <MeStatus />

  const result = requests.data

  return (
    <AccountLayout current="/account/event-requests">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Event requests</h1>
          <p className="mt-2 text-muted-foreground">We share your event details with a few matching suppliers per service. They see your name, phone or email only if you accept a proposal or share your contact. We do not send emails yet, so come back here to see new offers.</p>
        </div>
        {isCustomer && <Button asChild className="h-11 px-6"><Link href="/account/event-requests/new">Ask for offers</Link></Button>}
      </div>
      {cancel.isError && <div className="mt-6"><FormAlert error={toApiError(cancel.error)} /></div>}
      {me && !isCustomer ? (
        <CustomerAccessNote me={me} returnTo="/account/event-requests" />
      ) : requests.isError && !result ? (
        <div className="mt-8"><FormAlert error={toApiError(requests.error)} onRetry={() => void requests.refetch()} /></div>
      ) : !result ? (
        <div className="mt-8"><SkeletonRows label="Loading your requests…" rows={4} action boxed={false} /></div>
      ) : result.data.length === 0 ? (
        <div className="mt-8 rounded-lg bg-muted p-8 text-center">
          <p>You haven't sent any event requests yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Describe your event once, choose the services you need, and compare the offers here.</p>
        </div>
      ) : (
        <>
          <Updating busy={requests.isPlaceholderData}>
          <ul className="mt-8 divide-y divide-border border-y border-border">
            {result.data.map((request) => (
              <EventRequestItem key={request.id} request={request} consent={contactConsent} busy={cancel.isPending} onCancel={() => setCancelling(request.id)} />
            ))}
          </ul>
          </Updating>
          {result.meta.last_page > 1 && (
            <nav aria-label="Request pages" className="mt-6 flex items-center justify-between gap-4">
              <Button variant="outline" className="h-11 px-5" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span>
              <Button variant="outline" className="h-11 px-5" disabled={page >= result.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
            </nav>
          )}
        </>
      )}
      <ConfirmDialog
        open={cancelling !== null}
        title="Cancel this event request?"
        description="This can't be undone."
        confirmLabel="Yes, cancel the request"
        dismissLabel="Keep it"
        onConfirm={() => { if (cancelling) cancel.mutate(cancelling); setCancelling(null) }}
        onClose={() => setCancelling(null)}
      />
    </AccountLayout>
  )
}

export default AccountEventRequestsPage
