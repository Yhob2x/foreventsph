import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { getInquiries, inquiriesKey, updateInquiryStatus, type SupplierInquiry } from '@/lib/supplier/api'

const STATUS_LABEL: Record<SupplierInquiry['status'], string> = {
  new: 'New',
  viewed: 'Viewed',
  responded: 'Responded',
  closed: 'Closed',
}

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(new Date(value))
  : 'Not specified'

const money = (value: string | null) => value === null
  ? 'Not specified'
  : `₱${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 }).format(Number(value))}`

/** Minimal supplier inbox for verified direct inquiries (WP-1.10). */
export function SupplierInquiriesPage() {
  usePageTitle('Inquiries')
  const { active } = useActiveBusiness()
  const client = useQueryClient()
  const query = useQuery({
    queryKey: inquiriesKey(active?.id ?? ''),
    queryFn: () => getInquiries(active!.id),
    enabled: !!active?.id,
  })
  const update = useMutation({
    mutationFn: ({ inquiry, status }: { inquiry: SupplierInquiry; status: SupplierInquiry['status'] }) =>
      updateInquiryStatus(active!.id, inquiry.id, status),
    onSuccess: () => client.invalidateQueries({ queryKey: inquiriesKey(active!.id) }),
  })

  if (!active) return <p className="px-4 py-8 sm:px-6">This account has no business yet.</p>
  if (query.isPending) return <p role="status" className="px-4 py-8 text-muted-foreground sm:px-6">Loading inquiries…</p>
  if (query.isError) return <div className="px-4 py-8 sm:px-6"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>

  const inquiries = query.data.data

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Inquiries</h2>
          <p className="mt-1 text-sm text-muted-foreground">Private messages from customers who contacted {active.name}.</p>
        </div>
        <span className="text-sm text-muted-foreground">{query.data.meta.total} total</span>
      </div>

      <div className="mt-7">
        {inquiries.length === 0 ? (
          <SectionCard id="empty-inquiries" title="No inquiries yet" description="Verified customer inquiries will appear here.">
            <p className="text-sm text-muted-foreground">When a customer sends an inquiry and completes contact verification, it will appear in this inbox.</p>
          </SectionCard>
        ) : (
          <ul className="grid gap-4">
            {inquiries.map((item) => {
              const next = item.status === 'new' ? 'viewed' : item.status === 'viewed' ? 'responded' : item.status === 'responded' ? 'closed' : null
              const nextLabel = item.status === 'new' ? 'Mark as viewed' : item.status === 'viewed' ? 'Mark as responded' : 'Close inquiry'
              return (
                <li key={item.id} className="rounded-lg border border-border p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold">{item.contact.name}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">Received {date(item.created_at)}</p>
                    </div>
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{STATUS_LABEL[item.status]}</span>
                  </div>

                  <div className="mt-4 grid gap-3 rounded-md bg-muted/40 p-4 text-sm sm:grid-cols-2">
                    <div><span className="text-muted-foreground">Email</span><p className="break-all font-medium">{item.contact.email ?? 'Not provided'}</p></div>
                    <div><span className="text-muted-foreground">Mobile</span><p className="font-medium">{item.contact.mobile ?? 'Not provided'}</p></div>
                    <div><span className="text-muted-foreground">Event</span><p className="font-medium">{item.event.type ?? 'Not specified'}</p></div>
                    <div><span className="text-muted-foreground">Event date</span><p className="font-medium">{date(item.event.date)}</p></div>
                    <div><span className="text-muted-foreground">Location</span><p className="font-medium">{item.event.location ?? 'Not specified'}</p></div>
                    <div><span className="text-muted-foreground">Guests / budget</span><p className="font-medium">{item.event.guest_count ?? '—'} guests · {money(item.event.budget)}</p></div>
                  </div>

                  <div className="mt-4">
                    <h3 className="text-sm font-medium">Message</h3>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{item.message}</p>
                  </div>

                  {item.status === 'closed' && item.outcome && (
                    <p className="mt-3 text-sm text-muted-foreground">Outcome: {item.outcome.replaceAll('_', ' ')}</p>
                  )}

                  {next && (
                    <div className="mt-5 flex justify-end">
                      <Button type="button" disabled={update.isPending} onClick={() => update.mutate({ inquiry: item, status: next })}>
                        {update.isPending ? 'Updating…' : nextLabel}
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {update.isError && <div className="mt-4"><FormAlert error={toApiError(update.error)} /></div>}
    </div>
  )
}
