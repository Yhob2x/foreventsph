import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import {
  adminEventRequestsKey, decideEventRequest, getAdminEventRequest, listAdminEventRequests,
  type AdminEventRequestStatus, type EventRequestDecision, type EventRequestFilters,
} from '@/lib/admin/event-requests-api'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

const STATUS_LABEL: Record<AdminEventRequestStatus, string> = {
  draft: 'Draft', submitted: 'Submitted', matching: 'Matching', open: 'Open', closed: 'Closed',
  expired: 'Expired', cancelled: 'Cancelled', rejected_spam: 'Rejected as spam',
}
const LIVE: AdminEventRequestStatus[] = ['submitted', 'matching', 'open']
const selectClass = 'h-11 rounded-md border border-input bg-background px-3'
const formatDate = (value: string | null) => (value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString() : '')

/** Event requests (WP-2.5): customers' requests for manual follow-up. Suppliers never see them in Phase 2. */
export function AdminEventRequestsPage() {
  usePageTitle('Event requests')
  const client = useQueryClient()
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
  const filter = (key: keyof EventRequestFilters, value: string) => {
    setFilters({ ...filters, [key]: value })
    setPage(1)
  }
  const open = (id: string) => {
    setNote('')
    decide.reset()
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
        <p className="mt-1 text-sm text-muted-foreground">Customers' event requests for manual follow-up. No supplier can see them until matching exists. Customer contact details are for admins only.</p>
      </header>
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
        <DialogContent className="sm:max-w-md">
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
