import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { InquiryThread } from '@/components/inquiry-thread'
import { newInquiriesKey } from '@/components/supplier/new-counts'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { usePageTitle } from '@/hooks/use-page-title'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { peso } from '@/lib/format/price'
import { getInquiries, inquiriesKey, updateInquiryStatus, type SupplierInquiry, type SupplierInquiryPage } from '@/lib/supplier/api'
import { LoadingRows } from '@/components/admin/list-states'

const STATUS_LABEL: Record<SupplierInquiry['status'], string> = {
  new: 'New',
  viewed: 'Viewed',
  responded: 'Responded',
  closed: 'Closed',
}

const date = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(new Date(value))
  : 'Not specified'

type Outcome = NonNullable<SupplierInquiry['outcome']>
const OUTCOME_LABEL: Record<Outcome, string> = {
  // Supplier-reported results; "Booked" is not used for platform wording (UI_UX_GUIDELINES §16).
  booked: 'Hired',
  not_booked: 'Not hired',
  no_response: 'No response',
  spam: 'Spam',
}
// "Spam" keeps its own button; these are the choices offered when closing normally.
const CLOSE_OUTCOMES: Outcome[] = ['booked', 'not_booked', 'no_response']

const money = (value: string | null) => peso(value) ?? 'Not specified'

type Filter = SupplierInquiry['status'] | 'all'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  ...(Object.entries(STATUS_LABEL) as [SupplierInquiry['status'], string][]).map(([key, label]) => ({ key, label })),
]
const chip = (on: boolean) => `inline-flex h-11 items-center rounded-full border px-4 text-sm font-semibold ${on ? 'border-foreground bg-foreground text-white' : 'border-border hover:bg-muted'}`

/** Supplier inbox for direct inquiries (WP-1.10), with status filter and paging (WP-2.3a) and messages (WP-2.6). */
export function SupplierInquiriesPage() {
  usePageTitle('Inquiries')
  const { active } = useActiveBusiness()
  const client = useQueryClient()
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(1)
  const status = filter === 'all' ? undefined : filter
  const [params, setParams] = useSearchParams()
  const only = params.get('inquiry') ?? undefined // a message notification links to one inquiry
  const showAll = () => {
    const next = new URLSearchParams(params)
    next.delete('inquiry')
    setParams(next)
  }
  const listKey = [...inquiriesKey(active?.id ?? ''), only ? { inquiry: only } : { status, page }]
  const query = useQuery({
    queryKey: listKey,
    queryFn: () => getInquiries(active!.id, only ? { inquiry: only } : { status, page }),
    enabled: !!active?.id,
    placeholderData: keepPreviousData,
  })
  // Each card tracks its own update, so one change never disables the other cards.
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [updateError, setUpdateError] = useState<unknown>(null)
  // The inquiry being closed: its optional outcome, and whether the supplier already replied outside foreventsPh.
  const [closing, setClosing] = useState<{ id: string; outcome?: Outcome; replied: boolean } | null>(null)
  const [spam, setSpam] = useState<SupplierInquiry | null>(null)
  const update = useMutation({
    mutationFn: async ({ inquiry, status, outcome, replied }: { inquiry: SupplierInquiry; status: SupplierInquiry['status']; outcome?: SupplierInquiry['outcome']; replied?: boolean }) => {
      // A reply counts toward the response rate and tells the customer, so record it before closing.
      if (replied && inquiry.status !== 'responded') {
        if (inquiry.status === 'new') await updateInquiryStatus(active!.id, inquiry.id, 'viewed')
        await updateInquiryStatus(active!.id, inquiry.id, 'responded')
      }
      return updateInquiryStatus(active!.id, inquiry.id, status, outcome)
    },
    onMutate: ({ inquiry }) => {
      setUpdateError(null)
      setBusy((ids) => new Set(ids).add(inquiry.id))
    },
    onSuccess: () => setClosing(null),
    onError: setUpdateError,
    onSettled: (_data, _error, { inquiry }) => {
      setBusy((ids) => {
        const next = new Set(ids)
        next.delete(inquiry.id)
        return next
      })
      return client.invalidateQueries({ queryKey: inquiriesKey(active!.id) })
    },
  })
  // Seeing a new inquiry on screen marks it viewed, once per inquiry; the server ignores repeats.
  const viewed = useRef(new Set<string>())
  const markViewed = (inquiry: SupplierInquiry) => {
    if (inquiry.status !== 'new' || viewed.current.has(inquiry.id)) return
    viewed.current.add(inquiry.id)
    updateInquiryStatus(active!.id, inquiry.id, 'viewed').then((saved) => {
      // Update in place, so the card does not jump out of a "New" filter while the supplier reads it.
      client.setQueriesData<SupplierInquiryPage>({ queryKey: inquiriesKey(active!.id) }, (page) =>
        page && { ...page, data: page.data.map((item) => item.id === saved.id ? saved : item) })
      void client.invalidateQueries({ queryKey: newInquiriesKey(active!.id) })
    }, () => viewed.current.delete(inquiry.id))
  }
  const watch = (inquiry: SupplierInquiry) => (node: HTMLLIElement | null) => {
    if (!node || inquiry.status !== 'new') return
    if (typeof IntersectionObserver === 'undefined') return markViewed(inquiry)
    // Mostly on screen, or filling half of it (a long message on a phone).
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.intersectionRatio >= 0.5 || entry.intersectionRect.height >= window.innerHeight / 2)) {
        observer.disconnect()
        markViewed(inquiry)
      }
    }, { threshold: [0, 0.25, 0.5] })
    observer.observe(node)
    return () => observer.disconnect()
  }
  const choose = (next: Filter) => {
    setFilter(next)
    setPage(1)
  }

  if (!active) return <p className="px-4 py-8 sm:px-6">This account has no business yet.</p>
  if (query.isPending) return <div className="px-4 py-8 sm:px-6"><LoadingRows label="Loading inquiries…" /></div>
  if (query.isError) return <div className="px-4 py-8 sm:px-6"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>

  const inquiries = query.data.data
  const { current_page: current, last_page: last } = query.data.meta

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Inquiries</h2>
          <p className="mt-1 text-sm text-muted-foreground">Private messages from customers who contacted {active.name}.</p>
        </div>
        <span className="text-sm text-muted-foreground">{query.data.meta.total} total</span>
      </div>

      {only ? <Button type="button" variant="outline" className="mt-6 h-11" onClick={showAll}>Show all inquiries</Button> : <div role="group" aria-label="Filter by status" className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => choose(item.key)} className={chip(filter === item.key)}>
            {item.label}
          </button>
        ))}
      </div>}

      <div className="mt-6">
        {inquiries.length === 0 ? (
          <div className="rounded-lg border border-border p-5 sm:p-6">
            <h3 className="text-lg font-medium">{filter === 'all' ? 'No inquiries yet' : `No ${STATUS_LABEL[filter].toLowerCase()} inquiries`}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {filter === 'all' ? 'When a customer sends an inquiry, it appears here.' : 'Inquiries with this status appear here.'}
            </p>
          </div>
        ) : (
          <ul className="grid gap-4">
            {inquiries.map((item) => {
              const open = item.status !== 'closed'
              const isClosing = closing?.id === item.id
              return (
                <li key={`${item.id}${only ?? ''}`} ref={watch(item)} className="rounded-lg border border-border p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{item.contact.name}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">Received {date(item.created_at)}</p>
                    </div>
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{STATUS_LABEL[item.status]}</span>
                  </div>

                  <div className="mt-4 grid gap-3 rounded-md bg-muted/40 p-4 text-sm sm:grid-cols-2">
                    <div><span className="text-muted-foreground">Email</span><p className="break-all font-medium">{item.contact.email ? <a href={`mailto:${item.contact.email}`} className="underline">{item.contact.email}</a> : 'Not provided'}</p></div>
                    <div><span className="text-muted-foreground">Mobile</span><p className="font-medium">{item.contact.mobile ? <a href={`tel:${item.contact.mobile}`} className="underline">{item.contact.mobile}</a> : 'Not provided'}</p></div>
                    <div><span className="text-muted-foreground">Event</span><p className="font-medium">{item.event.type ?? 'Not specified'}</p></div>
                    <div><span className="text-muted-foreground">Event date</span><p className="font-medium">{date(item.event.date)}</p></div>
                    <div><span className="text-muted-foreground">Location</span><p className="font-medium">{item.event.location ?? 'Not specified'}</p></div>
                    <div><span className="text-muted-foreground">Guests / budget</span><p className="font-medium">{item.event.guest_count === null && item.event.budget === null ? 'Not specified' : `${item.event.guest_count === null ? 'Guests not specified' : `${item.event.guest_count.toLocaleString('en-PH')} guests`} · ${money(item.event.budget)}`}</p></div>
                  </div>

                  <div className="mt-4">
                    <h4 className="text-sm font-medium">Message</h4>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{item.message || <span className="text-muted-foreground">No message. See the event details above.</span>}</p>
                  </div>

                  {item.status === 'closed' && item.outcome && (
                    <p className="mt-3 text-sm text-muted-foreground">Outcome: {OUTCOME_LABEL[item.outcome]}</p>
                  )}

                  {item.thread
                    ? <InquiryThread thread={{ side: 'supplier', business: active.id, inquiry: item.id }} summary={item.thread} otherName={item.contact.name} defaultOpen={!!only} />
                    : <p className="mt-4 text-sm text-muted-foreground">Sent without an account, so reply by phone, email or Messenger.</p>}

                  {isClosing && (
                    <fieldset className="mt-5 rounded-md border border-border p-4">
                      <legend className="px-1 text-sm font-medium">Close this inquiry</legend>
                      <div role="group" aria-label="Outcome (optional)" className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-muted-foreground">Outcome (optional)</span>
                        {CLOSE_OUTCOMES.map((key) => (
                          <button key={key} type="button" aria-pressed={closing.outcome === key} disabled={busy.has(item.id)} onClick={() => setClosing({ ...closing, outcome: closing.outcome === key ? undefined : key })} className={chip(closing.outcome === key)}>
                            {OUTCOME_LABEL[key]}
                          </button>
                        ))}
                      </div>
                      {item.status !== 'responded' && (
                        <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
                          <input type="checkbox" className="size-5" checked={closing.replied} disabled={busy.has(item.id)} onChange={(event) => setClosing({ ...closing, replied: event.target.checked })} />
                          I already replied to this customer
                        </label>
                      )}
                      <div className="mt-4 flex flex-wrap justify-end gap-3">
                        <Button type="button" variant="ghost" className="h-11" disabled={busy.has(item.id)} onClick={() => setClosing(null)}>Cancel</Button>
                        <Button type="button" className="h-11" disabled={busy.has(item.id)} onClick={() => update.mutate({ inquiry: item, status: 'closed', outcome: closing.outcome, replied: closing.replied })}>
                          {busy.has(item.id) ? 'Closing…' : 'Close inquiry'}
                        </Button>
                      </div>
                    </fieldset>
                  )}

                  {open && !isClosing && (
                    <div className="mt-5 flex flex-wrap justify-end gap-3">
                      {/* The sender is not told, and it leaves the response rate alone. */}
                      <Button type="button" variant="ghost" className="h-11" disabled={busy.has(item.id)} onClick={() => setSpam(item)}>Close as spam</Button>
                      {item.status === 'viewed' && (
                        <Button type="button" variant="outline" className="h-11" disabled={busy.has(item.id)} onClick={() => update.mutate({ inquiry: item, status: 'responded' })}>
                          {busy.has(item.id) ? 'Updating…' : 'Mark as responded'}
                        </Button>
                      )}
                      <Button type="button" className="h-11" disabled={busy.has(item.id)} onClick={() => setClosing({ id: item.id, replied: false })}>Close</Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {last > 1 && (
        <nav aria-label="Inquiry pages" className="mt-6 flex items-center justify-between gap-3">
          <Button type="button" variant="outline" className="h-11" disabled={current <= 1 || query.isFetching} onClick={() => setPage(current - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {current} of {last}</span>
          <Button type="button" variant="outline" className="h-11" disabled={current >= last || query.isFetching} onClick={() => setPage(current + 1)}>Next</Button>
        </nav>
      )}
      {updateError != null && <div className="mt-4"><FormAlert error={toApiError(updateError)} /></div>}
      <ConfirmDialog
        open={spam !== null}
        title="Close as spam"
        description={spam ? `Close the inquiry from ${spam.contact.name} as spam? The sender is not told. This cannot be undone.` : ''}
        confirmLabel="Close as spam"
        onConfirm={() => { if (spam) update.mutate({ inquiry: spam, status: 'closed', outcome: 'spam' }); setSpam(null) }}
        onClose={() => setSpam(null)}
      />
    </div>
  )
}

export default SupplierInquiriesPage
