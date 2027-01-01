import { LabelText } from '@/components/ui/label-text'
import { controlClass } from '@/components/ui/field-class'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { formatDate } from '@/lib/admin/format'
import { HelpLink } from '@/components/help/help-link'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonCards, SkeletonText, Updating } from '@/components/skeletons'
import { chipClass as chip } from '@/components/ui/chip'
import { Button } from '@/components/ui/button'
import { AddBusiness } from '@/components/supplier/add-business'
import { InquiryThread } from '@/components/inquiry-thread'
import { InboxNav } from '@/components/supplier/inbox-nav'
import { OpenJobs } from '@/components/supplier/open-jobs'
import { SavedReplies } from '@/components/supplier/saved-replies'
import { ProposalEditor } from '@/components/supplier/proposal-editor'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { mayLeave } from '@/hooks/use-leave-warning'
import { useSearchParams } from '@/hooks/use-search-params'
import { withTime } from '@/lib/format/time'
import { toApiError } from '@/lib/api'
import { cn, mailto } from '@/lib/utils'
import { threadKey } from '@/lib/inquiry-messages'
import { keepPreviousOf } from '@/lib/keep-previous'
import { declineLead, getLead, getLeads, LEAD_DECLINE_REASONS, leadsKey, type LeadDeclineReason, type SupplierLead } from '@/lib/supplier/api'
import { PROPOSAL_STATUS_LABEL } from '@/lib/supplier/proposals'

const STATUS_LABEL: Record<SupplierLead['status'], string> = {
  delivered: 'New',
  viewed: 'Viewed',
  responded: 'Responded',
  declined: 'Declined',
  expired: 'No longer open',
}

const REASON_LABEL: Record<LeadDeclineReason, string> = {
  not_available: 'Not available on that date',
  outside_area: 'Outside my service area',
  budget_too_low: 'Budget too low',
  not_a_fit: 'Not a fit for my services',
  other: 'Other',
}

type Filter = SupplierLead['status'] | 'all'
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  ...(Object.entries(STATUS_LABEL) as [SupplierLead['status'], string][]).map(([key, label]) => ({ key, label })),
]
const date = (value: string | null) => value ? formatDate(value) : 'Not specified'
const PRIVACY = 'Customer contact details are shared only if the customer chooses you.'

/** Two ways to event requests in one place: those matching sent, and open jobs to apply to (WP-8.1). */
export function SupplierLeadsPage() {
  const { active } = useActiveBusiness()
  const [params] = useSearchParams()
  if (!active) return <AddBusiness />
  const jobs = params.get('view') === 'jobs'

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <InboxNav business={active} page={jobs ? 'jobs' : 'leads'} />
      <h2 className="text-2xl font-semibold tracking-tight">{jobs ? 'Open jobs' : 'Leads'}</h2>
      {jobs ? <OpenJobs key={active.id} business={active} /> : <LeadInbox />}
    </div>
  )
}

/** Supplier lead inbox (WP-3.2, UI_UX_GUIDELINES §11): list with status filters, detail beside it (stacked on mobile). */
function LeadInbox() {
  const { active, businesses } = useActiveBusiness()
  const client = useQueryClient()
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(1)
  const [params] = useSearchParams()
  const linked = params.get('lead') // a lead notification links to one lead
  const [selectedId, setSelectedId] = useState<string | null>(linked)
  // A later notification click on this page opens its lead too.
  const [openedLink, setOpenedLink] = useState(linked)
  if (linked !== openedLink) {
    setOpenedLink(linked)
    if (linked) setSelectedId(linked)
  }
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState<LeadDeclineReason | ''>('')
  const status = filter === 'all' ? undefined : filter
  const list = useQuery({
    queryKey: [...leadsKey(active?.id ?? ''), { status, page }],
    queryFn: () => getLeads(active!.id, { status, page }),
    enabled: !!active?.id,
    placeholderData: keepPreviousOf(leadsKey(active?.id ?? '')),
  })
  const detail = useQuery({
    queryKey: [...leadsKey(active?.id ?? ''), 'detail', selectedId],
    queryFn: () => getLead(active!.id, selectedId!),
    enabled: !!active?.id && !!selectedId,
  })
  // Wide screens show details beside the list, so start with the first lead there. A new one stays unopened:
  // opening it marks it, and its messages, as read.
  const first = list.isPlaceholderData ? undefined : list.data?.data[0]
  if (!selectedId && first && first.status !== 'delivered' && !first.thread?.unread && window.matchMedia?.('(min-width: 1024px)').matches) setSelectedId(first.id)
  const listed = list.data?.data.find((item) => item.id === selectedId)
  // Opening marks a new lead viewed on the server; refresh the list so its badge follows.
  useEffect(() => {
    if (active?.id && detail.data && listed && detail.data.status !== listed.status) {
      void client.invalidateQueries({ queryKey: [...leadsKey(active.id), { status, page }] })
      // The tab badge and dashboard count (subscription audit R8).
      void client.invalidateQueries({ queryKey: [...leadsKey(active.id), 'new-count'] })
    }
  }, [active?.id, client, detail.data, listed, page, status])
  const decline = useMutation({
    mutationFn: () => declineLead(active!.id, selectedId!, reason || null),
    onSuccess: (lead) => {
      setDeclining(false)
      client.setQueryData([...leadsKey(active!.id), 'detail', lead.id], lead)
      return client.invalidateQueries({ queryKey: leadsKey(active!.id) })
    },
  })
  // On a phone the details sit below the whole list, so bring them into view.
  const detailBox = useRef<HTMLElement>(null)
  // Choosing another lead or filter closes an open proposal and a message being written, so both ask first (mayLeave).
  const open = (id: string) => {
    if (id !== selectedId && !mayLeave()) return
    // The box is hidden on phones until a lead is chosen; it must show before it can take the focus.
    flushSync(() => setSelectedId(id))
    const box = detailBox.current
    const top = box?.getBoundingClientRect().top ?? 0
    if (!box || (top >= 0 && top < window.innerHeight / 2)) return
    box.focus({ preventScroll: true })
    box.scrollIntoView?.({ block: 'start' })
  }
  const choose = (next: Filter) => {
    if (!mayLeave()) return
    setFilter(next)
    setPage(1)
    setSelectedId(null)
  }

  if (!active) return null

  const leads = list.data?.data ?? []
  const { current_page: current, last_page: last } = list.data?.meta ?? { current_page: 1, last_page: 1 }
  const updating = list.isPlaceholderData
  const lead = detail.data ?? listed

  return (
    <>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Event requests foreventsPh matched to {active.name}, and jobs you applied to. {PRIVACY}</p>
          <HelpLink to="lead-or-job">What are leads and open jobs?</HelpLink>
          {/* BR-160 */}
          {active.role === 'owner' && businesses.filter((business) => business.role === 'owner').length > 1 && (
            <p className="mt-1 text-sm text-muted-foreground">You own more than one business. When they offer the same service, only one of them gets each event request.</p>
          )}
        </div>
        {list.data && !updating && <span className="text-sm text-muted-foreground">{list.data.meta.total} total</span>}
      </div>

      <div role="group" aria-label="Filter by status" className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => choose(item.key)} className={chip(filter === item.key)}>
            {item.label}
          </button>
        ))}
      </div>

      {/* Opening the last new lead empties the "New" list; the open lead must stay, and so must the reason one did not open. */}
      {!list.data && list.isError ? (
        <div className="mt-6"><FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} /></div>
      ) : !list.data || (updating && leads.length === 0 && !lead) ? (
        <div className="mt-6"><SkeletonCards label="Loading leads…" className="lg:grid-cols-2" action={false} /></div>
      ) : leads.length === 0 && !lead && !selectedId ? (
        <div className="mt-6 rounded-lg bg-muted px-6 py-10 text-center">
          <h3 className="text-lg font-medium">{filter === 'all' ? 'No leads yet' : `No ${STATUS_LABEL[filter].toLowerCase()} leads`}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {filter === 'all' ? 'When a customer’s event request matches your services and area, it appears here.' : 'Leads with this status appear here.'}
          </p>
          {filter === 'all' && <p className="mt-3 text-sm">You can also look for work yourself in <Link href={`/supplier/${active.slug}/leads?view=jobs`} className="font-semibold text-brand-strong underline">Open jobs</Link>.</p>}
          {list.data.meta.needs_verification && <p className="mt-3 text-sm">Leads go to verified businesses only. <Link href={`/supplier/${active.slug}/verification`} className="text-brand-strong underline">Get verified</Link> to receive them.</p>}
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Updating busy={updating}>
          <ul className="grid content-start gap-3" aria-label="Leads">
            {leads.map((item) => (
              <li key={item.id}>
                <button type="button" aria-current={item.id === selectedId ? 'true' : undefined} onClick={() => open(item.id)}
                  className={`w-full rounded-lg border p-4 text-left hover:bg-muted ${item.id === selectedId ? 'border-foreground' : 'border-border'}`}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-semibold">{item.category ?? 'Event request'} · {item.event_type ?? 'Event'}</span>
                    <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-xs font-medium">{STATUS_LABEL[item.status]}</span>
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{withTime(date(item.event_date), item.event_time)} · {item.location ?? 'Location not specified'}</span>
                  {item.proposal && <span className="mt-1 block text-sm">{PROPOSAL_STATUS_LABEL[item.proposal.status]}</span>}
                  {!!item.thread?.unread && <span className="mt-2 inline-block rounded-full bg-brand-subtle px-3 py-1 text-xs font-semibold text-brand-strong">{item.thread.unread} new {item.thread.unread === 1 ? 'message' : 'messages'}</span>}
                  {item.applied && !item.proposal && <span className="mt-1 block text-sm">You applied. Send your proposal so the customer sees it.</span>}
                </button>
              </li>
            ))}
          </ul>
          </Updating>

          <section ref={detailBox} tabIndex={-1} aria-label="Lead details" className={cn('scroll-mt-20 rounded-lg border border-border p-5 outline-none', !selectedId && 'hidden lg:block')}>
            {!lead ? (
              detail.isError ? <FormAlert error={toApiError(detail.error)} onRetry={() => void detail.refetch()} />
                : selectedId ? <Loading label="Loading lead…"><div className="skeleton h-7 w-3/5 rounded" /><SkeletonText lines={6} className="mt-4 gap-3" /></Loading>
                  : <p className="text-sm text-muted-foreground">Select a lead to see the event details.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">{lead.category ?? 'Event request'} for a {lead.event_type ?? 'event'}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{lead.applied ? 'You applied on' : 'Received'} {date(lead.received_at)}</p>
                    {lead.applied && !lead.proposal && <p className="mt-1 text-sm font-semibold">The customer sees your application when you send a proposal.</p>}
                  </div>
                  <span className="flex items-center gap-3">
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{STATUS_LABEL[lead.status]}</span>
                    {(lead.status === 'delivered' || lead.status === 'viewed') && (
                      <Button type="button" variant="outline" className="h-11" onClick={() => { setReason(''); decline.reset(); setDeclining(true) }}>Decline</Button>
                    )}
                  </span>
                </div>
                <dl className="mt-4 grid gap-3 rounded-md bg-muted/40 p-4 text-sm sm:grid-cols-2">
                  <div><dt className="text-muted-foreground">Event date</dt><dd className="font-medium">{withTime(date(lead.event_date), lead.event_time)}</dd></div>
                  <div><dt className="text-muted-foreground">Town or city</dt><dd className="font-medium">{lead.location ?? 'Not specified'}</dd></div>
                  <div><dt className="text-muted-foreground">Guests</dt><dd className="font-medium">{lead.guest_count ?? 'Not specified'}</dd></div>
                  <div><dt className="text-muted-foreground">Budget</dt><dd className="font-medium">{lead.budget_band ?? 'Not specified'}</dd></div>
                  <div className="sm:col-span-2"><dt className="text-muted-foreground">Services requested</dt><dd className="font-medium">{lead.requested_services.join(', ')}</dd></div>
                </dl>
                {lead.notes && (
                  <div className="mt-4">
                    <h4 className="text-sm font-medium">Notes from the customer</h4>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{lead.notes}</p>
                  </div>
                )}
                {lead.shared_contact ? (
                  <section aria-label="Contact details" className="mt-4 rounded-md border border-primary/30 bg-primary/5 p-4 text-sm">
                    <h4 className="font-semibold">Contact details</h4>
                    <p className="mt-1 text-muted-foreground">
                      {lead.shared_contact.shared_via === 'proposal_accepted' ? 'The customer accepted your proposal and' : 'The customer'} shared these details with you on {date(lead.shared_contact.shared_at)}.
                      This is not a booking or payment. Agree the details with the customer directly.
                    </p>
                    <dl className="mt-3 grid gap-2 sm:grid-cols-3">
                      <div><dt className="text-muted-foreground">Name</dt><dd className="font-medium">{lead.shared_contact.name}</dd></div>
                      <div><dt className="text-muted-foreground">Email</dt><dd className="font-medium break-all"><a href={mailto(lead.shared_contact.email)} className="underline">{lead.shared_contact.email}</a></dd></div>
                      <div><dt className="text-muted-foreground">Mobile</dt><dd className="font-medium">{lead.shared_contact.mobile ? <a href={`tel:${lead.shared_contact.mobile}`} className="underline">{lead.shared_contact.mobile}</a> : 'Not provided'}</dd></div>
                    </dl>
                  </section>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">{lead.contact_hidden ? 'Customer contact details are hidden while your business is suspended.' : PRIVACY}</p>
                )}
                {lead.status === 'declined' && (
                  <p className="mt-3 text-sm text-muted-foreground">You declined this lead{lead.decline_reason ? `: ${REASON_LABEL[lead.decline_reason].toLowerCase()}` : ''}.</p>
                )}
                {lead.status === 'expired' && <p className="mt-3 text-sm text-muted-foreground">This request is no longer open.</p>}
                <ProposalEditor key={lead.id} business={active} lead={lead} onSaved={(updated) => {
                  client.setQueryData([...leadsKey(active.id), 'detail', updated.id], updated)
                  void client.invalidateQueries({ queryKey: [...leadsKey(active.id), { status, page }] })
                  // A withdrawn proposal closes the messages.
                  void client.invalidateQueries({ queryKey: threadKey({ side: 'supplier', business: active.id, lead: updated.id }) })
                }} />
                {lead.thread && (
                  <InquiryThread key={`thread-${lead.id}`} thread={{ side: 'supplier', business: active.id, lead: lead.id }} summary={lead.thread} otherName={lead.shared_contact?.name ?? 'Customer'} defaultOpen={lead.thread.unread > 0} startLabel="Message the customer"
                    tools={(insert) => <SavedReplies businessId={active.id} name={lead.shared_contact?.name ?? null} onInsert={insert} />} />
                )}
                {detail.isError && <div className="mt-4"><FormAlert error={toApiError(detail.error)} onRetry={() => void detail.refetch()} /></div>}
              </>
            )}
          </section>
        </div>
      )}

      {last > 1 && (
        <nav aria-label="Lead pages" className="mt-6 flex items-center justify-between gap-3">
          <Button type="button" variant="outline" className="h-11" disabled={current <= 1 || list.isFetching} onClick={() => setPage(current - 1)}>Previous</Button>
          <span className="text-sm text-muted-foreground">Page {current} of {last}</span>
          <Button type="button" variant="outline" className="h-11" disabled={current >= last || list.isFetching} onClick={() => setPage(current + 1)}>Next</Button>
        </nav>
      )}

      <Dialog open={declining} onOpenChange={setDeclining}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Decline this lead?</DialogTitle>
            <DialogDescription>Declining is free. The customer is not told who declined.</DialogDescription>
          </DialogHeader>
          <label className="grid gap-2 text-sm font-medium">
            <LabelText>Reason (optional)</LabelText>
            <select value={reason} onChange={(event) => setReason(event.target.value as LeadDeclineReason | '')} className={controlClass}>
              <option value="">No reason</option>
              {LEAD_DECLINE_REASONS.map((value) => <option key={value} value={value}>{REASON_LABEL[value]}</option>)}
            </select>
          </label>
          {decline.isError && <FormAlert error={toApiError(decline.error)} />}
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={() => setDeclining(false)}>Keep lead</Button>
            <Button type="button" size="lg" disabled={decline.isPending} onClick={() => decline.mutate()}>{decline.isPending ? 'Declining…' : 'Decline lead'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default SupplierLeadsPage
