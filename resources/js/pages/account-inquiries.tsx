import { Link, router } from '@inertiajs/react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { InquiryThread } from '@/components/inquiry-thread'
import { EmptyState } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { AccountLayout } from '@/components/public/account-layout'
import { Button } from '@/components/ui/button'
import { mayLeave } from '@/hooks/use-leave-warning'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDate } from '@/lib/admin/format'
import { withTime } from '@/lib/format/time'
import { toApiError } from '@/lib/api'
import { useSearchParams } from '@/hooks/use-search-params'
import { eventPlanKeys } from '@/lib/event-plans'
import type { MyInquiry } from '@/lib/public/my-inquiries'
import { listMyInquiries, myInquiriesKey, startOrganizerPlan } from '@/lib/public/my-inquiries'
import { SkeletonRows, Updating } from '@/components/skeletons'

// Never implies a booking or that the supplier wrote back (MASTER_BLUEPRINT §9.1.6): statuses are the supplier's own marks.
const STATUS_LABEL: Record<MyInquiry['status'], string> = {
  sent: 'Sent',
  seen: 'Seen by supplier',
  replied: 'Supplier marked as replied',
  closed: 'Closed',
}

const dateOrNull = (value: string | null) => value ? formatDate(value) : null

/** Inquiries the signed-in customer sent, newest first (WP-2.6). */
export function AccountInquiriesPage() {
  usePageTitle('Your inquiries')
  const { data: me, isPending } = useMe()
  const [page, setPage] = useState(1)
  const [params, setParams] = useSearchParams()
  const only = params.get('inquiry') // a message notification links to one inquiry
  const inquiries = useQuery({
    queryKey: [...myInquiriesKey, only ?? page],
    queryFn: () => (only ? listMyInquiries(1, only) : listMyInquiries(page)),
    enabled: !!me,
    placeholderData: keepPreviousData,
  })

  if (!me && !isPending) return <MeStatus />

  const result = inquiries.data

  return (
    <AccountLayout current="/account/inquiries">
      <h1 className="text-3xl font-semibold tracking-tight">Inquiries</h1>
      <p className="mt-2 text-muted-foreground">Inquiries you sent to suppliers while signed in. Only you can see this list. We email you when a supplier answers here. Suppliers can also answer in Messenger.</p>
      {only && <Button variant="outline" className="mt-4 h-11 px-5" onClick={() => { if (mayLeave()) setParams({}) }}>Show all inquiries</Button>}
      {inquiries.isError && !result ? (
        <div className="mt-8"><FormAlert error={toApiError(inquiries.error)} onRetry={() => void inquiries.refetch()} /></div>
      ) : !result ? (
        <div className="mt-8"><SkeletonRows label="Loading your inquiries…" rows={5} avatar boxed={false} /></div>
      ) : result.data.length === 0 ? (
        <div className="mt-8">
          {only ? <EmptyState>This inquiry is no longer available.</EmptyState>
            : <EmptyState action={<Button asChild className="h-11 px-6"><Link href="/?view=suppliers">Explore suppliers</Link></Button>}>You haven't sent any inquiries yet.</EmptyState>}
        </div>
      ) : (
        <>
          <Updating busy={inquiries.isPlaceholderData}>
          <ul className="mt-8 divide-y divide-border border-y border-border">
            {result.data.map((inquiry) => <InquiryRow key={`${inquiry.id}${only ?? ''}`} inquiry={inquiry} openThread={!!only} />)}
          </ul>
          </Updating>
          {result.meta.last_page > 1 && (
            <nav aria-label="Inquiry pages" className="mt-6 flex items-center justify-between gap-4">
              <Button variant="outline" className="h-11 px-5" disabled={page <= 1} onClick={() => { if (mayLeave()) setPage(page - 1) }}>Previous</Button>
              <span className="text-sm text-muted-foreground">Page {result.meta.current_page} of {result.meta.last_page}</span>
              <Button variant="outline" className="h-11 px-5" disabled={page >= result.meta.last_page} onClick={() => { if (mayLeave()) setPage(page + 1) }}>Next</Button>
            </nav>
          )}
        </>
      )}
    </AccountLayout>
  )
}

/** A full event package (WP-8.2): when both agree, the customer opens a shared plan with the organizer. */
function FullPackage({ inquiry, name }: { inquiry: MyInquiry; name: string }) {
  const client = useQueryClient()
  const [asking, setAsking] = useState(false)
  const start = useMutation({
    mutationFn: () => startOrganizerPlan(inquiry.id),
    onSuccess: (plan) => {
      void client.invalidateQueries({ queryKey: myInquiriesKey })
      void client.invalidateQueries({ queryKey: eventPlanKeys.mine })
      router.visit(`/account/plans/${plan}`)
    },
  })
  const offer = inquiry.full_package!
  return (
    <div className="mt-3 rounded-lg bg-muted p-4 text-sm sm:ml-16">
      <p className="font-semibold">{offer.name}</p>
      {offer.plan ? <Button asChild className="mt-3 h-11 px-5"><Link href={`/account/plans/${offer.plan}`}>Open the event</Link></Button>
        : offer.can_start && <>
          <p className="mt-1 text-muted-foreground">Agreed with {name}? Start the event to plan it together here. This is not a booking or a payment.</p>
          <Button type="button" className="mt-3 h-11 px-5" disabled={start.isPending} onClick={() => setAsking(true)}>{start.isPending ? 'Starting…' : 'Start the event'}</Button>
        </>}
      {start.isError && <div className="mt-3"><FormAlert error={toApiError(start.error)} /></div>}
      <ConfirmDialog
        open={asking} isSafe title={`Start the event with ${name}?`} confirmLabel="Start the event" dismissLabel="Not yet"
        description={`${name} will see and can change everything in this plan, also the guests, budget and documents. The plan stays yours, and you can remove them at any time under People.`}
        onClose={() => setAsking(false)} onConfirm={() => { setAsking(false); start.mutate() }}
      />
    </div>
  )
}

function InquiryRow({ inquiry, openThread }: { inquiry: MyInquiry; openThread: boolean }) {
  const name = inquiry.supplier.name ?? 'Supplier'
  const eventDate = withTime(dateOrNull(inquiry.event_date), inquiry.event_time)

  return (
    <li className="py-4">
      <div className="flex items-start gap-4">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-semibold" aria-hidden="true">
        {inquiry.supplier.logo_url ? <img src={inquiry.supplier.logo_url} alt="" className="size-full object-cover" /> : name.charAt(0).toUpperCase()}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-row sm:gap-4">
      <div className="min-w-0 sm:flex-1">
        <p className="font-semibold break-words">
          {inquiry.supplier.slug ? <Link href={`/suppliers/${inquiry.supplier.slug}`} className="hover:underline">{name}</Link> : name}
          {!inquiry.supplier.slug && <span className="ml-2 text-sm font-normal text-muted-foreground">(no longer listed)</span>}
        </p>
        <p className="text-sm text-muted-foreground">
          {[inquiry.event_type, eventDate].filter(Boolean).join(' · ') || 'No event details'}
        </p>
        <p className="text-sm text-muted-foreground">Sent {formatDate(inquiry.created_at)}</p>
      </div>
      <span className="shrink-0 rounded-full border border-border px-3 py-1 text-sm">{inquiry.thread?.unread ? 'New message' : STATUS_LABEL[inquiry.status]}</span>
      </div>
      </div>
      {inquiry.full_package && (inquiry.full_package.plan || inquiry.full_package.can_start) && <FullPackage inquiry={inquiry} name={name} />}
      {inquiry.thread && <InquiryThread thread={{ side: 'customer', inquiry: inquiry.id }} summary={inquiry.thread} otherName={name} defaultOpen={openThread} opening={inquiry.message ? { body: inquiry.message, created_at: inquiry.created_at } : undefined} />}
    </li>
  )
}

export default AccountInquiriesPage
