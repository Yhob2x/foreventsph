import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { Loading, SkeletonCards, SkeletonPanel, SkeletonText, Updating } from '@/components/skeletons'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { SavedNote } from '@/components/supplier/section-card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { isFirstLoad } from '@/lib/keep-previous'
import { toApiError } from '@/lib/api'
import { formatDate } from '@/lib/admin/format'
import {
  adminEventRequestsKey, decideEventRequest, getAdminEventRequest, getMatchingSettings, listAdminEventRequests,
  matchingSettingsKey, rematchEventRequest, updateMatchingSettings,
  type AdminEventRequest, type AdminEventRequestStatus, type EventRequestDecision, type EventRequestFilters,
} from '@/lib/admin/event-requests-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { withTime } from '@/lib/format/time'
import { peso } from '@/lib/format/price'
import { toast } from '@/lib/toast'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { mailto } from '@/lib/utils'

const STATUS_LABEL: Record<AdminEventRequestStatus, string> = {
  draft: 'Draft', submitted: 'Submitted', matching: 'Matching', open: 'Open', closed: 'Closed',
  expired: 'Expired', cancelled: 'Cancelled', rejected_spam: 'Rejected as spam',
}
const FILTERS = ['category', 'location', 'date_from', 'date_to'] as const satisfies (keyof EventRequestFilters)[]
const LIVE: AdminEventRequestStatus[] = ['submitted', 'matching', 'open']
// WP-3.2: lead states and why a candidate was not sent the lead (LeadDistributionStatus, LeadMatchReason).
const LEAD_STATUS: Record<string, string> = { delivered: 'not opened yet', viewed: 'viewed', declined: 'declined', expired: 'expired' }
const MATCH_REASON: Record<string, string> = {
  location: 'Does not serve the town',
  budget: 'Over budget',
  guests: 'Packages too small for the guests',
  not_published: 'Not published',
  not_verified: 'Not verified',
  nobody_to_answer: 'No member can sign in to answer',
  entitlement: 'Plan has matched leads off',
  already_holding: 'Already has this request',
  lead_cap: 'Monthly lead cap reached',
  same_owner: 'Another business of the same owner has this request',
  cap_reached: 'Service already has enough suppliers',
}

/** OD-15 matching limits (WP-3.1). Super admins only; the server enforces `settings.manage`. */
function MatchingSettingsCard() {
  const client = useQueryClient()
  const settings = useQuery({ queryKey: matchingSettingsKey, queryFn: getMatchingSettings })
  const save = useMutation({
    mutationFn: updateMatchingSettings,
    onSuccess: (data) => client.setQueryData(matchingSettingsKey, data),
  })
  if (!settings.data) return settings.isError ? <FormAlert error={toApiError(settings.error)} onRetry={() => void settings.refetch()} /> : <SkeletonPanel label="Loading matching limits…" lines={2} />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    save.mutate({ suppliers_per_category: Number(form.get('suppliers_per_category')), monthly_lead_cap: Number(form.get('monthly_lead_cap')) })
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-border p-4 text-sm sm:p-5" aria-labelledby="matching-limits">
      <h2 id="matching-limits" className="text-base font-semibold">Matching limits</h2>
      <p className="text-muted-foreground">Apply to the next matching run. Requests already matched keep their leads.</p>
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-1.5 max-sm:w-full"><span className="font-medium">Suppliers per service (1–50)</span>
          <input name="suppliers_per_category" type="number" min={1} max={50} required defaultValue={settings.data.suppliers_per_category} className={controlClass} />
        </label>
        <label className="grid gap-1.5 max-sm:w-full"><span className="font-medium">Leads per supplier per month (1–500)</span>
          <input name="monthly_lead_cap" type="number" min={1} max={500} required defaultValue={settings.data.monthly_lead_cap} className={controlClass} />
        </label>
        <Button type="submit" variant="outline" className="h-11" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save limits'}</Button>
        <SavedNote show={save.isSuccess} />
      </div>
      {save.isError && <FormAlert error={toApiError(save.error)} />}
    </form>
  )
}

/** Names the services that need follow-up while the request itself no longer waits in the queue: no match when others have one, or everyone declined. */
function NoMatchYet({ request }: { request: AdminEventRequest }) {
  const { categories, unmatched_categories: unmatched, declined_categories: declined } = request
  return <>
    {unmatched.length > 0 && unmatched.length < categories.length && <p className="font-medium text-warning">No match yet: {unmatched.join(', ')}</p>}
    {declined.length > 0 && <p className="font-medium text-warning">Everyone declined: {declined.join(', ')}</p>}
  </>
}

/** Event requests (WP-2.5): customers' requests for follow-up; since WP-3.1 also the suppliers each was matched with. */
export function AdminEventRequestsPage() {
  usePageTitle('Event requests')
  const client = useQueryClient()
  const { data: me } = useMe()
  const { params, page, change, filter: setParams } = useListParams()
  // New requests are the queue, so they show first; "all" is a choice in the URL.
  const status = params.get('status') ?? 'submitted'
  const filters: EventRequestFilters = {
    ...(status !== 'all' && { status: status as AdminEventRequestStatus }),
    ...Object.fromEntries(FILTERS.flatMap((key) => (params.get(key) ? [[key, params.get(key)!]] : []))),
  }
  const query = useQuery({ queryKey: [...adminEventRequestsKey, filters, page], queryFn: () => listAdminEventRequests(filters, page), placeholderData: keepPreviousData })
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const [openId, setOpenId] = useState<string | null>(null)
  const detail = useQuery({ queryKey: [...adminEventRequestsKey, 'detail', openId], queryFn: () => getAdminEventRequest(openId as string), enabled: !!openId })
  const [note, setNote] = useState('')
  const decide = useMutation({
    mutationFn: (decision: EventRequestDecision) => decideEventRequest(openId as string, decision, note.trim()),
    onSuccess: (_, decision) => {
      setOpenId(null)
      toast(decision === 'close' ? 'Request closed.' : 'Request rejected as spam.')
    },
    // Also after a refusal: another admin or the customer may have closed it already.
    onSettled: () => void client.invalidateQueries({ queryKey: adminEventRequestsKey }),
  })
  const rematch = useMutation({
    mutationFn: () => rematchEventRequest(openId as string),
    onSettled: () => void client.invalidateQueries({ queryKey: adminEventRequestsKey }),
  })
  const filter = (key: keyof EventRequestFilters, value: string) => setParams({ [key]: value })
  const open = (id: string) => {
    setNote('')
    decide.reset()
    rematch.reset()
    setOpenId(id)
  }
  const submit = (decision: EventRequestDecision) => (event?: FormEvent) => {
    event?.preventDefault()
    if (note.trim().length >= 5) decide.mutate(decision)
  }
  const request = detail.data
  const narrowed = status !== 'submitted' || !!(filters.category || filters.location || filters.date_from || filters.date_to)

  return (
    <AdminPage title="Event requests" intro="Customers' event requests. Matched suppliers get the event details only; customer contact details are for admins only. Follow up by hand when nothing matched.">
      <FilterBar className="grid-cols-2">
        <FilterField label="Status">
          <select value={status} onChange={(event) => filter('status', event.target.value)} className={controlClass}>
            <option value="all">All</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Service">
          <select value={filters.category ?? ''} onChange={(event) => filter('category', event.target.value)} className={controlClass}>
            <option value="">All</option>
            {(categories.data ?? []).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </FilterField>
        <FilterField label="Town or city">
          <select value={filters.location ?? ''} onChange={(event) => filter('location', event.target.value)} className={controlClass}>
            <option value="">All</option>
            {(locations.data ?? []).filter((item) => item.type === 'city' || item.type === 'municipality').map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </FilterField>
        {/* Side by side on phones; from `sm` they join the filter row. */}
        <div className="col-span-2 grid grid-cols-2 gap-4 sm:contents">
          <FilterField label="Event from">
            <input type="date" value={filters.date_from ?? ''} onChange={(event) => filter('date_from', event.target.value)} className={controlClass} />
          </FilterField>
          <FilterField label="Event to">
            <input type="date" value={filters.date_to ?? ''} onChange={(event) => filter('date_to', event.target.value)} className={controlClass} />
          </FilterField>
        </div>
      </FilterBar>
      {isFirstLoad(query) && <SkeletonCards label="Loading requests…" count={4} className="xl:grid-cols-2" />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {!query.isPlaceholderData && query.data?.data.length === 0 && (
        <EmptyState action={narrowed && <Button variant="outline" className="h-11" onClick={() => setParams({ status: '', ...Object.fromEntries(FILTERS.map((key) => [key, ''])) })}>Clear filters</Button>}>
          {narrowed ? 'No event requests match these filters.' : 'No new event requests are waiting.'}
        </EmptyState>
      )}
      {query.data && query.data.data.length > 0 && (
        <Updating busy={query.isPlaceholderData}>
          <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {query.data.data.map((item) => (
              <li key={item.id} className="flex flex-col gap-1.5 rounded-lg border border-border p-4 text-sm sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-base font-semibold">{[item.event_type, withTime(item.event_date && formatDate(item.event_date), item.event_time), item.location].filter(Boolean).join(' · ')}</p>
                  <StatusPill status={item.status} label={STATUS_LABEL[item.status]} />
                </div>
                <p>{item.categories.join(', ')}</p>
                <NoMatchYet request={item} />
                <p className="text-muted-foreground">{item.guest_count.toLocaleString('en-PH')} guests{item.budget_total ? ` · Budget ${peso(item.budget_total)}` : ''} · Sent {formatDate(item.created_at)}</p>
                {item.notes && <p className="line-clamp-4 break-words whitespace-pre-line">{item.notes}</p>}
                <div className="mt-auto pt-3"><Button size="sm" variant="outline" className={rowButtonClass} onClick={() => open(item.id)}>Follow up</Button></div>
              </li>
            ))}
          </ul>
        </Updating>
      )}
      {query.data && <Pagination meta={query.data.meta} page={page} noun={['request', 'requests']} onPage={(next) => change({ page: String(next) })} />}
      {me?.roles.includes('super_admin') && <MatchingSettingsCard />}
      <Dialog open={!!openId} onOpenChange={(value) => { if (!value) setOpenId(null) }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <form onSubmit={submit('close')} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Follow up</DialogTitle>
              <DialogDescription>Contact the customer yourself. Never pass these details to a supplier without the customer's say-so.</DialogDescription>
            </DialogHeader>
            {detail.isPending && <Loading label="Loading the request…"><SkeletonText lines={6} className="gap-2" /></Loading>}
            {detail.isError && <FormAlert error={toApiError(detail.error)} onRetry={() => void detail.refetch()} />}
            {request && (
              <div className="grid gap-1 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-semibold">{request.customer?.name ?? 'Customer details erased'}</p>
                  <StatusPill status={request.status} label={STATUS_LABEL[request.status]} />
                </div>
                {request.customer && <p><a href={mailto(request.customer.email)} className="break-all text-brand-strong underline">{request.customer.email}</a></p>}
                {request.customer?.mobile_number && <p><a href={`tel:${request.customer.mobile_number}`} className="text-brand-strong underline">{request.customer.mobile_number}</a></p>}
                {request.admin_note && <p className="text-muted-foreground">Note: {request.admin_note}</p>}
                <h3 className="mt-4 font-semibold">Matched suppliers</h3>
                {request.leads.length === 0 ? (
                  <p className="text-muted-foreground">{request.matched_at ? 'No supplier matched. Follow up by hand.' : 'Matching has not run yet.'}</p>
                ) : (
                  <ul className="grid gap-1">
                    {request.leads.map((lead) => <li key={`${lead.supplier.slug}-${lead.distributed_at}`}>{lead.supplier.name ?? 'Removed supplier'} · {lead.category} · {LEAD_STATUS[lead.status] ?? lead.status}{lead.source === 'applied' && ' · applied'}</li>)}
                  </ul>
                )}
                <NoMatchYet request={request} />
                {request.matches.length > 0 && (
                  <>
                    <h3 className="mt-4 font-semibold">Candidates considered</h3>
                    <div className="max-h-64 overflow-auto" tabIndex={0} role="group" aria-label="Candidates considered">
                      <table className="w-full text-left text-xs">
                        <thead><tr className="text-muted-foreground"><th scope="col" className="py-1.5 pr-3 font-medium">Service</th><th scope="col" className="py-1.5 pr-3 font-medium">Supplier</th><th scope="col" className="py-1.5 pr-3 font-medium">Rank</th><th scope="col" className="py-1.5 font-medium">Outcome</th></tr></thead>
                        <tbody>
                          {request.matches.map((match) => (
                            <tr key={`${match.category}-${match.supplier.slug}`} className="border-t border-border">
                              <td className="py-1.5 pr-3">{match.category}</td>
                              <td className="py-1.5 pr-3">{match.supplier.name ?? 'Removed supplier'}</td>
                              <td className="py-1.5 pr-3">{match.rank_position ?? '—'}</td>
                              <td className="py-1.5">{match.is_selected ? 'Sent the lead' : (MATCH_REASON[match.reason ?? ''] ?? match.reason)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {LIVE.includes(request.status) && (
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" size="sm" className="h-11 md:h-9" disabled={rematch.isPending} onClick={() => rematch.mutate()}>
                      {rematch.isPending ? 'Matching…' : 'Run matching again'}
                    </Button>
                    {rematch.isSuccess && <span role="status" className="text-muted-foreground">{rematch.data.meta.new_leads === 0 ? 'No new suppliers.' : `${rematch.data.meta.new_leads} new.`}</span>}
                  </div>
                )}
                {rematch.isError && <FormAlert error={toApiError(rematch.error)} />}
              </div>
            )}
            {/* Outside the form fields: after a refusal the reloaded request may have none left. */}
            {decide.isError && <FormAlert error={toApiError(decide.error)} />}
            {/* A cancelled request can still be marked as spam: fake ones are often cancelled right away. */}
            {request && (LIVE.includes(request.status) || request.status === 'cancelled') && (
              <>
                <label className="grid gap-1.5 text-sm font-medium">
                  Follow-up note (admins only, at least 5 characters)
                  <textarea value={note} onChange={(event) => setNote(event.target.value)} required minLength={5} maxLength={2000} rows={3} className={textareaClass} />
                </label>
                <DialogFooter>
                  <Button type="button" variant="destructive" size="lg" disabled={decide.isPending || note.trim().length < 5} onClick={submit('reject-spam')}>Reject as spam</Button>
                  {request.status !== 'cancelled' && <Button type="submit" size="lg" disabled={decide.isPending || note.trim().length < 5}>{decide.isPending ? 'Saving…' : 'Mark closed'}</Button>}
                </DialogFooter>
              </>
            )}
          </form>
        </DialogContent>
      </Dialog>
    </AdminPage>
  )
}

export default AdminEventRequestsPage
