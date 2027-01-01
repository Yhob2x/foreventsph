import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { formatDate } from '@/lib/admin/format'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { InquiryThread } from '@/components/inquiry-thread'
import { AddBusiness } from '@/components/supplier/add-business'
import { InboxNav } from '@/components/supplier/inbox-nav'
import { MakeQuotation } from '@/components/supplier/quotation-dialog'
import { QuotationList } from '@/components/supplier/quotation-list'
import { SavedReplies } from '@/components/supplier/saved-replies'
import { newInquiriesKey } from '@/components/supplier/new-counts'
import { SkeletonCards, Updating } from '@/components/skeletons'
import { chipClass as chip } from '@/components/ui/chip'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { mayLeave } from '@/hooks/use-leave-warning'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { keepPreviousOf } from '@/lib/keep-previous'
import { peso } from '@/lib/format/price'
import { withTime } from '@/lib/format/time'
import { getInquiries, inquiriesKey, moveInquiryToInbox, updateInquiryStatus, type SupplierInquiry } from '@/lib/supplier/api'
import { manilaToday } from '@/lib/supplier/promo-discount'
import { mailto } from '@/lib/utils'

const noContact = (item: SupplierInquiry) => item.contact.hidden ? 'Hidden while your business is suspended' : 'Not provided'
/** The name to write in a reply, where there is one this business may see. */
const nameFor = (item: SupplierInquiry) => item.contact.hidden || item.contact.erased ? null : item.contact.name
/** A guest may leave only a name; the form then sends them on to Messenger. */
const onlyAName = (item: SupplierInquiry) => !item.contact.hidden && !item.contact.email && !item.contact.mobile && !item.thread
/** The event is over and the result is not recorded yet; the reminder notice names this mark (WP-9.16). */
const eventPassed = (item: SupplierInquiry) => item.status !== 'closed' && !!item.event.date && item.event.date < manilaToday()
const STATUS_LABEL: Record<SupplierInquiry['status'], string> = {
  new: 'New',
  viewed: 'Viewed',
  responded: 'Responded',
  closed: 'Closed',
}

const date = (value: string | null) => value ? formatDate(value) : 'Not specified'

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

type Filter = SupplierInquiry['status'] | 'all' | 'filtered'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  ...(Object.entries(STATUS_LABEL) as [SupplierInquiry['status'], string][]).map(([key, label]) => ({ key, label })),
]

/** The Inquiries tab: the inbox, or the saved quotations (WP-9.21). */
export function SupplierInquiriesPage() {
  const { active } = useActiveBusiness()
  const [params] = useSearchParams()
  if (!active) return <AddBusiness />
  const quotations = params.get('view') === 'quotations'
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <InboxNav business={active} page={quotations ? 'quotations' : 'inquiries'} />
      {quotations ? <QuotationList business={active} /> : <InquiryInbox />}
    </div>
  )
}

/** Supplier inbox for direct inquiries (WP-1.10), with status filter and paging (WP-2.3a) and messages (WP-2.6). */
function InquiryInbox() {
  const { active } = useActiveBusiness()
  const client = useQueryClient()
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(1)
  const held = filter === 'filtered'
  const status = filter === 'all' || filter === 'filtered' ? undefined : filter
  const [params, setParams] = useSearchParams()
  const only = params.get('inquiry') ?? undefined // a message notification links to one inquiry
  const showAll = () => {
    if (!mayLeave()) return
    const next = new URLSearchParams(params)
    next.delete('inquiry')
    setParams(next)
  }
  const listKey = [...inquiriesKey(active?.id ?? ''), only ? { inquiry: only } : { status, page, ...(held && { filtered: true }) }]
  const query = useQuery({
    queryKey: listKey,
    queryFn: () => getInquiries(active!.id, only ? { inquiry: only } : { status, page, ...(held && { filtered: true }) }),
    enabled: !!active?.id,
    placeholderData: keepPreviousOf(inquiriesKey(active?.id ?? '')),
  })
  // Each card tracks its own update, so one change never disables the other cards.
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [updateError, setUpdateError] = useState<unknown>(null)
  // The inquiry being closed: its optional outcome, and whether the supplier already replied outside foreventsPh.
  const [closing, setClosing] = useState<{ id: string; outcome?: Outcome; replied: boolean } | null>(null)
  const [spam, setSpam] = useState<SupplierInquiry | null>(null)
  const update = useMutation({
    mutationFn: async ({ inquiry, status, outcome, replied }: { inquiry: SupplierInquiry; status: SupplierInquiry['status']; outcome?: SupplierInquiry['outcome']; replied?: boolean }) => {
      // "Responded" tells the customer, so record it before closing.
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
  const release = useMutation({
    mutationFn: (id: string) => moveInquiryToInbox(active!.id, id),
    onMutate: () => setUpdateError(null),
    onSuccess: () => {
      setFilter('all')
      setPage(1)
    },
    onError: setUpdateError,
    onSettled: () => client.invalidateQueries({ queryKey: inquiriesKey(active!.id) }),
  })
  // One inquiry open at a time, so the inbox stays a short list (owner feedback 2026-12-24). A notification link opens its inquiry.
  const [openId, setOpenId] = useState<string | null>(only ?? null)
  // Opening a new inquiry marks it viewed (subscription audit R8): the supplier now sees every detail. Sent once per visit.
  const marked = useRef<Set<string>>(new Set())
  useEffect(() => {
    const item = query.data?.data.find((row) => row.id === openId)
    if (!active?.id || !item || held || item.status !== 'new' || marked.current.has(item.id)) return
    marked.current.add(item.id)
    const key = listKey
    void updateInquiryStatus(active.id, item.id, 'viewed').then(() => {
      // Update the row in place, so a "New" filter does not empty itself while the supplier reads it; refresh only the counts.
      client.setQueryData<typeof query.data>(key, (old) => old && { ...old, data: old.data.map((row) => row.id === item.id ? { ...row, status: 'viewed' as const } : row) })
      void client.invalidateQueries({ queryKey: newInquiriesKey(active.id) })
    }, () => marked.current.delete(item.id))
    // listKey changes with the data it names; openId and query.data are the triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, client, held, openId, query.data])
  const choose = (next: Filter) => {
    if (!mayLeave()) return
    setOpenId(null)
    setFilter(next)
    setPage(1)
  }
  const goTo = (next: number) => {
    if (!mayLeave()) return
    setOpenId(null)
    setPage(next)
  }
  // Reading or answering changes the status, so a refreshed "New" list no longer holds the open inquiry.
  // It stays in its place until it is closed; otherwise the reply being typed would disappear with it.
  const place = query.data?.data.findIndex((row) => row.id === openId) ?? -1
  const [lastOpen, setLastOpen] = useState<{ item: SupplierInquiry; place: number } | null>(null)
  const openItem = query.data?.data[place]
  if (openItem && openItem !== lastOpen?.item) setLastOpen({ item: openItem, place })
  const left = !openItem && !!query.data && !query.isPlaceholderData && lastOpen?.item.id === openId ? lastOpen : null
  const leftQuery = useQuery({
    queryKey: [...inquiriesKey(active?.id ?? ''), { inquiry: left?.item.id }],
    queryFn: () => getInquiries(active!.id, { inquiry: left!.item.id }),
    enabled: !!active?.id && !!left,
  })

  if (!active) return null

  const listed = query.data?.data ?? []
  const inquiries = left ? [...listed.slice(0, left.place), leftQuery.data?.data[0] ?? left.item, ...listed.slice(left.place)] : listed
  const { current_page: current, last_page: last } = query.data?.meta ?? { current_page: 1, last_page: 1 }
  const updating = query.isPlaceholderData

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Inquiries</h2>
          <p className="mt-1 text-sm text-muted-foreground">Private messages from customers who contacted {active.name}.</p>
        </div>
        {query.data && !updating && <span className="text-sm text-muted-foreground">{query.data.meta.total} total</span>}
      </div>

      {only ? <Button type="button" variant="outline" className="mt-6 h-11" onClick={showAll}>Show all inquiries</Button> : <div role="group" aria-label="Filter by status" className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => choose(item.key)} className={chip(filter === item.key)}>
            {item.label}
          </button>
        ))}
        {(held || (query.data?.meta.filtered ?? 0) > 0) && (
          <button type="button" aria-pressed={held} onClick={() => choose('filtered')} className={chip(held)}>Filtered ({query.data?.meta.filtered ?? 0})</button>
        )}
      </div>}
      {held && <p className="mt-3 text-sm text-muted-foreground">These looked like spam, so we did not tell you about them. If one is from a real customer, move it to your inbox. The customer was asked to send it again, so check for a second one.</p>}

      <div className="mt-6">
        {!query.data && query.isError ? (
          <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
        ) : !query.data || (updating && inquiries.length === 0) ? (
          <SkeletonCards label="Loading inquiries…" count={4} action={false} />
        ) : inquiries.length === 0 && only ? (
          <p className="rounded-lg border border-border p-5 sm:p-6">This inquiry is no longer available.</p>
        ) : inquiries.length === 0 ? (
          <div className="rounded-lg bg-muted px-6 py-10 text-center">
            <h3 className="text-lg font-medium">{filter === 'all' ? 'No inquiries yet' : filter === 'filtered' ? 'No filtered inquiries' : `No ${STATUS_LABEL[filter].toLowerCase()} inquiries`}</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {filter === 'all' ? 'When a customer sends an inquiry, it appears here.' : held ? 'Inquiries that look like spam appear here.' : 'Inquiries with this status appear here.'}
            </p>
          </div>
        ) : (
          <Updating busy={updating}>
          <ul className="grid gap-2">
            {inquiries.map((item) => {
              const isClosing = closing?.id === item.id
              const open = openId === item.id
              return (
                <li key={`${item.id}${only ?? ''}`} className={`min-w-0 rounded-lg border ${open ? 'border-foreground/30' : 'border-border'}`}>
                  <h3>
                    <button type="button" aria-expanded={open} aria-controls={`inquiry-${item.id}`} onClick={() => { if (mayLeave()) setOpenId(open ? null : item.id) }}
                      className="flex w-full items-start gap-3 rounded-lg p-4 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring sm:p-5">
                      {item.status === 'new' && <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-brand" />}
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-col sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2">
                          <span className={item.status === 'new' ? 'font-bold' : 'font-semibold'}>{item.contact.name}</span>
                          <span className="text-sm text-muted-foreground">{[item.event.type, withTime(item.event.date && date(item.event.date), item.event.time)].filter(Boolean).join(' · ')}</span>
                        </span>
                        {!open && <span className="mt-0.5 block truncate text-sm text-muted-foreground">{item.message || 'No message'}</span>}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{STATUS_LABEL[item.status]}</span>
                        <span className="text-xs text-muted-foreground">{date(item.created_at)}</span>
                        {!held && eventPassed(item) && <span className="text-xs font-semibold text-brand-strong">Event passed</span>}
                        {(item.thread?.unread ?? 0) > 0 && <span className="text-xs font-semibold text-brand-strong">{item.thread!.unread} unread</span>}
                      </span>
                    </button>
                  </h3>
                  {open && <div id={`inquiry-${item.id}`} className="border-t border-border px-4 pb-5 sm:px-5">

                  <p className="pt-4 text-sm text-muted-foreground">Received {date(item.created_at)}</p>
                  <div className="mt-3 grid gap-3 rounded-md bg-muted/40 p-4 text-sm sm:grid-cols-2">
                    <div><span className="text-muted-foreground">Email</span><p className="break-all font-medium">{item.contact.email ? <a href={mailto(item.contact.email)} className="underline">{item.contact.email}</a> : noContact(item)}</p></div>
                    <div><span className="text-muted-foreground">Mobile</span><p className="font-medium">{item.contact.mobile ? <a href={`tel:${item.contact.mobile}`} className="underline">{item.contact.mobile}</a> : noContact(item)}</p></div>
                    <div><span className="text-muted-foreground">Event</span><p className="font-medium">{item.event.type ?? 'Not specified'}</p></div>
                    <div><span className="text-muted-foreground">Event date</span><p className="font-medium">{withTime(date(item.event.date), item.event.time)}</p></div>
                    <div><span className="text-muted-foreground">Location</span><p className="font-medium">{item.event.location ?? 'Not specified'}</p></div>
                    <div><span className="text-muted-foreground">Guests / budget</span><p className="font-medium">{item.event.guest_count === null && item.event.budget === null ? 'Not specified' : `${item.event.guest_count === null ? 'Guests not specified' : `${item.event.guest_count.toLocaleString('en-PH')} guests`} · ${money(item.event.budget)}`}</p></div>
                  </div>

                  <div className="mt-4">
                    <h4 className="text-sm font-medium">Message</h4>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{item.message || <span className="text-muted-foreground">No message. See the event details above.</span>}</p>
                  </div>

                  {item.full_package && (
                    <div className="mt-4 rounded-md bg-brand-subtle p-4 text-sm">
                      <p className="font-semibold">Full event package: {item.full_package.name}</p>
                      {item.full_package.plan
                        ? <Button asChild className="mt-3 h-11"><Link href={`/account/plans/${item.full_package.plan}`}>Open the event</Link></Button>
                        : <p className="mt-1">When you both agree, ask the customer to open Inquiries in their account and choose Start the event. Then you can run the event with them here.</p>}
                    </div>
                  )}

                  {item.status === 'closed' && item.outcome && (
                    <p className="mt-3 text-sm text-muted-foreground">Outcome: {OUTCOME_LABEL[item.outcome]}</p>
                  )}

                  {held ? (
                    <div className="mt-5 flex justify-end">
                      <Button type="button" className="h-11" disabled={release.isPending} onClick={() => release.mutate(item.id)}>{release.isPending ? 'Moving…' : 'Move to inbox'}</Button>
                    </div>
                  ) : item.thread
                    ? <InquiryThread thread={{ side: 'supplier', business: active.id, inquiry: item.id }} summary={item.thread} otherName={item.contact.name} defaultOpen={!!only}
                      tools={(insert) => <SavedReplies businessId={active.id} name={nameFor(item)} onInsert={insert} />} />
                    : <p className="mt-4 text-sm text-muted-foreground">{onlyAName(item) ? 'Sent without an account or contact details, so you cannot reply from here. The customer may write to you in Messenger.' : 'Sent without an account, so reply by phone, email or Messenger. We did not check that these contact details belong to the sender.'} It does not affect your response rate.</p>}
                  {item.thread?.can_send && (
                    <p className="mt-3 text-sm text-muted-foreground">Only a reply in Messages counts toward your response rate. If you answered in Messenger or by phone, send a short reply here too. Do it before you close the inquiry.</p>
                  )}

                  {!held && active.status !== 'suspended' && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {/* With messages they are beside the box to write in; a guest is answered elsewhere. */}
                      {!item.thread && <SavedReplies businessId={active.id} name={nameFor(item)} />}
                      <MakeQuotation business={active} from={{ inquiry: item.id }} />
                    </div>
                  )}

                  {!held && eventPassed(item) && active.status !== 'suspended' && (
                    <p className="mt-5 rounded-md bg-brand-subtle p-4 text-sm">This event has passed. Were you hired? Close the inquiry and choose Hired or Not hired. After that you can no longer send messages here.</p>
                  )}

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

                  {item.status !== 'closed' && !isClosing && !held && active.status !== 'suspended' && (
                    <div className="mt-5 flex flex-wrap justify-end gap-3">
                      {/* The sender is not told, and it leaves the response rate alone. */}
                      <Button type="button" variant="ghost" className="h-11" disabled={busy.has(item.id)} onClick={() => setSpam(item)}>Close as spam</Button>
                      {item.status === 'viewed' && (
                        <Button type="button" variant="outline" className="h-11" disabled={busy.has(item.id)} onClick={() => update.mutate({ inquiry: item, status: 'responded' })}>
                          {busy.has(item.id) ? 'Updating…' : 'Mark as responded'}
                        </Button>
                      )}
                      <Button type="button" variant="outline" className="h-11" disabled={busy.has(item.id)} onClick={() => setClosing({ id: item.id, replied: false })}>Close inquiry</Button>
                    </div>
                  )}
                  </div>}
                </li>
              )
            })}
          </ul>
          </Updating>
        )}
      </div>
      {last > 1 && (
        <nav aria-label="Inquiry pages" className="mt-6 flex items-center justify-between gap-3">
          <Button type="button" variant="outline" className="h-11" disabled={current <= 1 || query.isFetching} onClick={() => goTo(current - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {current} of {last}</span>
          <Button type="button" variant="outline" className="h-11" disabled={current >= last || query.isFetching} onClick={() => goTo(current + 1)}>Next</Button>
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
