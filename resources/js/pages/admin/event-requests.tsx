import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { SavedNote } from '@/components/supplier/section-card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import {
  adminEventRequestsKey, decideEventRequest, getAdminEventRequest, getMatchingSettings, listAdminEventRequests,
  matchingSettingsKey, rematchEventRequest, updateMatchingSettings,
  type AdminEventRequestStatus, type EventRequestDecision, type EventRequestFilters,
} from '@/lib/admin/event-requests-api'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

const STATUS_LABEL: Record<AdminEventRequestStatus, string> = {
  draft: 'Draft', submitted: 'Submitted', matching: 'Matching', open: 'Open', closed: 'Closed',
  expired: 'Expired', cancelled: 'Cancelled', rejected_spam: 'Rejected as spam',
}
const LIVE: AdminEventRequestStatus[] = ['submitted', 'matching', 'open']
const selectClass = 'h-11 rounded-md border border-input bg-background px-3'
// WP-3.2: lead states and why a candidate was not sent the lead (LeadDistributionStatus, LeadMatchReason).
const LEAD_STATUS: Record<string, string> = { delivered: 'not opened yet', viewed: 'viewed', declined: 'declined', expired: 'expired' }
const MATCH_REASON: Record<string, string> = {
  location: 'Does not serve the town',
  budget: 'Over budget',
  guests: 'Packages too small for the guests',
  not_published: 'Not published',
  not_verified: 'Not verified',
  entitlement: 'Plan has matched leads off',
  already_holding: 'Already has this request',
  lead_cap: 'Monthly lead cap reached',
  cap_reached: 'Service already has enough suppliers',
}
const formatDate = (value: string | null) => (value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString() : '')

/** OD-15 matching limits (WP-3.1). Super admins only; the server enforces `settings.manage`. */
function MatchingSettingsCard() {
  const client = useQueryClient()
  const settings = useQuery({ queryKey: matchingSettingsKey, queryFn: getMatchingSettings })
  const save = useMutation({
    mutationFn: updateMatchingSettings,
    onSuccess: (data) => client.setQueryData(matchingSettingsKey, data),
  })
  if (!settings.data) return settings.isError ? <FormAlert error={toApiError(settings.error)} /> : null

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    save.mutate({ suppliers_per_category: Number(form.get('suppliers_per_category')), monthly_lead_cap: Number(form.get('monthly_lead_cap')) })
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-border p-4 text-sm" aria-labelledby="matching-limits">
      <h2 id="matching-limits" className="text-base font-semibold">Matching limits</h2>
      <p className="text-muted-foreground">Apply to the next matching run. Requests already matched keep their leads.</p>
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-1.5"><span className="font-medium">Suppliers per service (1–50)</span>
          <input name="suppliers_per_category" type="number" min={1} max={50} required defaultValue={settings.data.suppliers_per_category} className={selectClass} />
        </label>
        <label className="grid gap-1.5"><span className="font-medium">Leads per supplier per month (1–500)</span>
          <input name="monthly_lead_cap" type="number" min={1} max={500} required defaultValue={settings.data.monthly_lead_cap} className={selectClass} />
        </label>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save limits'}</Button>
        <SavedNote show={save.isSuccess} />
      </div>
      {save.isError && <FormAlert error={toApiError(save.error)} />}
    </form>
  )
}

/** Event requests (WP-2.5): customers' requests for follow-up; since WP-3.1 also the suppliers each was matched with. */
export function AdminEventRequestsPage() {
  usePageTitle('Event requests')
  const client = useQueryClient()
  const { data: me } = useMe()
  const [filters, setFilters] = useState<EventRequestFilters>({ status: 'submitted' })
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: [...adminEventRequestsKey, filters, page], queryFn: () => listAdminEventRequests(filters, page) })
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const [openId, setOpenId] = useState<string | null>(null)
  const detail = useQuery({ queryKey: [...adminEventRequestsKey, 'detail', openId], queryFn: () => getAdminEventRequest(openId as string), enabled: !!openId })
  const [note, setNote] = useState('')
  const decide = useMutation({
    mutationFn: (decision: EventRequestDecision) => decideEventRequest(openId as string, decision, note.trim()),
    onSuccess: () => {
      setOpenId(null)
      void client.invalidateQueries({ queryKey: adminEventRequestsKey })
    },
  })
  const rematch = useMutation({
    mutationFn: () => rematchEventRequest(openId as string),
    onSuccess: () => void client.invalidateQueries({ queryKey: adminEventRequestsKey }),
  })
  const filter = (key: keyof EventRequestFilters, value: string) => {
    setFilters({ ...filters, [key]: value })
    setPage(1)
  }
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

  return (
    <div className="grid gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Event requests</h1>
        <p className="mt-1 text-sm text-muted-foreground">Customers' event requests. Matched suppliers get the event details only; customer contact details are for admins only. Follow up by hand when nothing matched.</p>
      </header>
      {me?.roles.includes('super_admin') && <MatchingSettingsCard />}
      <div className="flex flex-wrap gap-4">
        <label className="grid gap-1.5 text-sm"><span className="font-medium">Status</span>
          <select value={filters.status ?? ''} onChange={(event) => filter('status', event.target.value)} className={selectClass}>
            <option value="">All</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm"><span className="font-medium">Service</span>
          <select value={filters.category ?? ''} onChange={(event) => filter('category', event.target.value)} className={selectClass}>
            <option value="">All</option>
            {(categories.data ?? []).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm"><span className="font-medium">Town or city</span>
          <select value={filters.location ?? ''} onChange={(event) => filter('location', event.target.value)} className={selectClass}>
            <option value="">All</option>
            {(locations.data ?? []).filter((item) => item.type === 'city' || item.type === 'municipality').map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm"><span className="font-medium">Event from</span>
          <input type="date" value={filters.date_from ?? ''} onChange={(event) => filter('date_from', event.target.value)} className={selectClass} />
        </label>
        <label className="grid gap-1.5 text-sm"><span className="font-medium">Event to</span>
          <input type="date" value={filters.date_to ?? ''} onChange={(event) => filter('date_to', event.target.value)} className={selectClass} />
        </label>
      </div>
      {query.isPending && <p className="text-sm text-muted-foreground">Loading requests…</p>}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.data.length === 0 && <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No event requests match these filters.</p>}
      {query.data && query.data.data.length > 0 && (
        <ul className="grid gap-4 lg:grid-cols-2">
          {query.data.data.map((item) => (
            <li key={item.id} className="grid gap-1 rounded-lg border border-border p-4 text-sm">
              <p className="font-medium">{[item.event_type, formatDate(item.event_date), item.location].filter(Boolean).join(' · ')}</p>
              <p>{item.categories.join(', ')}</p>
              <p className="text-muted-foreground">{item.guest_count} guests{item.budget_total ? ` · ₱${Number(item.budget_total).toLocaleString('en-PH')}` : ''}</p>
              {item.notes && <p className="whitespace-pre-line break-words">{item.notes}</p>}
              <p className="text-muted-foreground">{STATUS_LABEL[item.status]} · sent {formatDate(item.created_at)}</p>
              <div className="mt-2"><Button size="sm" variant="outline" onClick={() => open(item.id)}>Follow up</Button></div>
            </li>
          ))}
        </ul>
      )}
      {query.data && query.data.meta.last_page > 1 && (
        <div className="flex items-center gap-3 text-sm">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span>Page {query.data.meta.current_page} of {query.data.meta.last_page}</span>
          <Button variant="outline" disabled={page >= query.data.meta.last_page} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
      <Dialog open={!!openId} onOpenChange={(value) => { if (!value) setOpenId(null) }}>
        <DialogContent className="sm:max-w-2xl">
          <form onSubmit={submit('close')} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Follow up</DialogTitle>
              <DialogDescription>Contact the customer yourself. Never pass these details to a supplier without the customer's say-so.</DialogDescription>
            </DialogHeader>
            {detail.isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
            {detail.isError && <FormAlert error={toApiError(detail.error)} />}
            {request && (
              <div className="grid gap-1 text-sm">
                <p className="font-medium">{request.customer?.name ?? 'Deleted account'}</p>
                {request.customer && <p><a href={`mailto:${request.customer.email}`} className="text-primary underline">{request.customer.email}</a></p>}
                {request.customer?.mobile_number && <p>{request.customer.mobile_number}</p>}
                <p className="text-muted-foreground">Status: {STATUS_LABEL[request.status]}</p>
                {request.admin_note && <p className="text-muted-foreground">Note: {request.admin_note}</p>}
                <h3 className="mt-3 font-medium">Matched suppliers</h3>
                {request.leads.length === 0 ? (
                  <p className="text-muted-foreground">{request.matched_at ? 'No supplier matched. Follow up by hand.' : 'Matching has not run yet.'}</p>
                ) : (
                  <ul className="grid gap-1">
                    {request.leads.map((lead) => <li key={`${lead.supplier.slug}-${lead.distributed_at}`}>{lead.supplier.name ?? 'Removed supplier'} · {lead.category} · {LEAD_STATUS[lead.status] ?? lead.status}</li>)}
                  </ul>
                )}
                {request.matches.length > 0 && (
                  <>
                    <h3 className="mt-3 font-medium">Candidates considered</h3>
                    <div className="max-h-64 overflow-auto">
                      <table className="w-full text-left text-xs">
                        <thead><tr className="text-muted-foreground"><th className="py-1 pr-2 font-medium">Service</th><th className="py-1 pr-2 font-medium">Supplier</th><th className="py-1 pr-2 font-medium">Rank</th><th className="py-1 font-medium">Outcome</th></tr></thead>
                        <tbody>
                          {request.matches.map((match) => (
                            <tr key={`${match.category}-${match.supplier.slug}`} className="border-t border-border">
                              <td className="py-1 pr-2">{match.category}</td>
                              <td className="py-1 pr-2">{match.supplier.name ?? 'Removed supplier'}</td>
                              <td className="py-1 pr-2">{match.rank_position ?? '—'}</td>
                              <td className="py-1">{match.is_selected ? 'Sent the lead' : (MATCH_REASON[match.reason ?? ''] ?? match.reason)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                {LIVE.includes(request.status) && (
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <Button type="button" variant="outline" size="sm" disabled={rematch.isPending} onClick={() => rematch.mutate()}>
                      {rematch.isPending ? 'Matching…' : 'Run matching again'}
                    </Button>
                    {rematch.isSuccess && <span role="status" className="text-muted-foreground">{rematch.data.meta.new_leads === 0 ? 'No new suppliers.' : `${rematch.data.meta.new_leads} new.`}</span>}
                  </div>
                )}
                {rematch.isError && <FormAlert error={toApiError(rematch.error)} />}
              </div>
            )}
            {request && LIVE.includes(request.status) && (
              <>
                <label className="grid gap-1.5 text-sm font-medium">
                  Follow-up note (admins only, at least 5 characters)
                  <textarea value={note} onChange={(event) => setNote(event.target.value)} required minLength={5} maxLength={2000} rows={3} className="rounded-md border border-input bg-background px-3 py-2 font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30" />
                </label>
                {decide.isError && <FormAlert error={toApiError(decide.error)} />}
                <DialogFooter>
                  <Button type="button" variant="destructive" size="lg" disabled={decide.isPending || note.trim().length < 5} onClick={submit('reject-spam')}>Reject as spam</Button>
                  <Button type="submit" size="lg" disabled={decide.isPending || note.trim().length < 5}>{decide.isPending ? 'Saving…' : 'Mark closed'}</Button>
                </DialogFooter>
              </>
            )}
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default AdminEventRequestsPage
