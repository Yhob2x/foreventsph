import { Optional } from '@/components/ui/label-text'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { BusinessPicker, type PickedBusiness } from '@/components/admin/business-picker'
import { controlClass, rowButtonClass, textareaClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Needs } from '@/components/admin/list-states'
import { SkeletonTable } from '@/components/skeletons'
import { MIN_REASON, ReasonDialog } from '@/components/admin/reason-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { formatDateTime } from '@/lib/admin/format'
import { adminFeaturedKey, createFeatured, endFeatured, listFeatured, type FeaturedPlacement } from '@/lib/admin/billing'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { adminTaxonomyKey, listAdminLocations, listTaxonomy } from '@/lib/taxonomy/api'
import { toast } from '@/lib/toast'

const COLUMNS = [{ label: 'Business' }, { label: 'Category' }, { label: 'Place' }, { label: 'Runs' }, { label: 'Label' }, { label: 'Payment' }, { label: 'Actions', srOnly: true }]
const EMPTY = { supplier: null as PickedBusiness | null, category: '', location: '', starts_at: '', ends_at: '', label: 'Featured' as FeaturedPlacement['label'], payment_reference: '', no_payment: false, reason: '' }
/** A datetime-local value is Manila wall time (UI_UX_GUIDELINES §16). */
const manila = (value: string) => `${value}:00+08:00`

function CreateForm() {
  const client = useQueryClient()
  const categories = useQuery({ queryKey: adminTaxonomyKey('categories'), queryFn: () => listTaxonomy('categories') })
  // shortcut: every active place in one list; switch to a search box if admins activate hundreds.
  const places = useQuery({ queryKey: [...adminTaxonomyKey('locations'), { active: '1' }], queryFn: () => listAdminLocations({ active: '1' }) })
  const [form, setForm] = useState(EMPTY)
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }))
  const create = useMutation({
    mutationFn: () => createFeatured({
      supplier: form.supplier?.slug ?? '',
      category: form.category || null, location: form.location || null,
      starts_at: manila(form.starts_at), ends_at: manila(form.ends_at), label: form.label,
      reason: form.reason.trim(), no_payment: form.no_payment, payment_reference: form.no_payment ? null : form.payment_reference.trim(),
    }),
    onSuccess: (placement) => {
      setForm(EMPTY)
      toast(`${placement.supplier.name} is scheduled.`)
      void client.invalidateQueries({ queryKey: adminFeaturedKey })
    },
  })

  return (
    <form onSubmit={(event) => { event.preventDefault(); create.mutate() }} aria-labelledby="featured-new" className="grid gap-4 rounded-lg border border-border p-4 sm:p-5">
      <h2 id="featured-new" className="text-lg font-semibold">Schedule a featured place</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><BusinessPicker id="featured-business" value={form.supplier} onChange={(supplier) => { create.reset(); set({ supplier }) }} /></div>
        <label className="grid gap-2 text-sm">
          <span className="font-medium">Category <Optional /></span>
          <select value={form.category} onChange={(event) => set({ category: event.target.value })} className={controlClass}>
            <option value="">Any category</option>
            {categories.data?.filter((item) => item.is_active).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm">
          <span className="font-medium">Place <Optional /></span>
          <select value={form.location} onChange={(event) => set({ location: event.target.value })} className={controlClass}>
            <option value="">Any place</option>
            {places.data?.map((item) => <option key={item.slug} value={item.slug}>{item.parent ? `${item.name}, ${item.parent.name}` : item.name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm">
          <span className="font-medium">Starts (Manila time)</span>
          <Input type="datetime-local" required value={form.starts_at} onChange={(event) => set({ starts_at: event.target.value })} />
        </label>
        <label className="grid gap-2 text-sm">
          <span className="font-medium">Ends (Manila time)</span>
          <Input type="datetime-local" required min={form.starts_at || undefined} value={form.ends_at} onChange={(event) => set({ ends_at: event.target.value })} />
        </label>
        <label className="grid content-start gap-2 text-sm">
          <span className="font-medium">Label</span>
          <select value={form.label} onChange={(event) => set({ label: event.target.value as FeaturedPlacement['label'] })} className={controlClass}>
            <option value="Featured">Featured</option>
            <option value="Sponsored">Sponsored</option>
          </select>
        </label>
        <div className="grid content-start gap-2 text-sm">
          <label htmlFor="featured-payment" className="font-medium">Payment reference</label>
          <Input id="featured-payment" required={!form.no_payment} disabled={form.no_payment} minLength={4} maxLength={100} value={form.no_payment ? '' : form.payment_reference} onChange={(event) => set({ payment_reference: event.target.value })} />
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={form.no_payment} onChange={(event) => set({ no_payment: event.target.checked })} />
            No payment for this place
          </label>
        </div>
        <label className="grid gap-2 text-sm sm:col-span-2">
          <span className="font-medium">Why this business (audit log, the supplier does not read it)</span>
          <textarea required minLength={MIN_REASON} maxLength={500} rows={2} value={form.reason} onChange={(event) => set({ reason: event.target.value })} className={textareaClass} />
        </label>
      </div>
      {(categories.isError || places.isError) && <FormAlert error={toApiError(categories.error ?? places.error)} onRetry={() => { void categories.refetch(); void places.refetch() }} />}
      <FormAlert error={create.isError ? withFieldMessage(create.error) : null} />
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" size="lg" className="h-11" aria-describedby="featured-needs" disabled={create.isPending || !form.supplier || form.reason.trim().length < MIN_REASON}>{create.isPending ? 'Saving…' : 'Schedule'}</Button><Needs id="featured-needs" items={[!form.supplier && 'choose a business', form.reason.trim().length < MIN_REASON && `write a reason (at least ${MIN_REASON} characters)`]} /></div>
    </form>
  )
}

/** Featured placements (WP-4.4): labeled slots above organic supplier results. */
export function AdminFeaturedPage() {
  usePageTitle('Featured')
  const client = useQueryClient()
  const query = useQuery({ queryKey: adminFeaturedKey, queryFn: listFeatured })
  const [ending, setEnding] = useState<FeaturedPlacement | null>(null)
  const end = useMutation({
    mutationFn: ({ placement, reason }: { placement: FeaturedPlacement; reason: string }) => endFeatured(placement.id, reason),
    onSuccess: (placement) => { setEnding(null); toast(`Ended the featured place of ${placement.supplier.name}.`) },
    onSettled: () => void client.invalidateQueries({ queryKey: adminFeaturedKey }),
  })
  // Live vs upcoming as of the last load; the list refetches after every change.
  const now = query.dataUpdatedAt

  return (
    <AdminPage title="Featured (paid)" intro="Shows a business above the normal results, always with a label. It never changes the order of the results. It needs a plan with featured placement. The business is told when you schedule a place and when you end one early.">
      <CreateForm />
      <section aria-labelledby="featured-list" className="grid gap-4">
        <h2 id="featured-list" className="text-lg font-semibold">Live and upcoming</h2>
        {query.isPending && <SkeletonTable label="Loading featured places…" columns={COLUMNS} rows={3} />}
        {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
        {query.data?.length === 0 && <EmptyState>No featured places are live or scheduled.</EmptyState>}
        {query.data && query.data.length > 0 && (
          <DataTable caption="Live and upcoming featured places" columns={COLUMNS}>
            {query.data.map((placement) => (
              <Row key={placement.id}>
                <RowHeader>
                  <span className="grid gap-1">
                    <a href={`/suppliers/${placement.supplier.slug}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-brand-strong underline">{placement.supplier.name}</a>
                    {placement.week && <span className="text-xs font-normal text-muted-foreground">Bought by the supplier</span>}
                    {placement.week === 'waiting' ? <StatusPill status="pending" label="Waiting for payment check" /> : placement.showing === false
                      ? <><StatusPill status="inactive" label="Not showing" /><span className="text-xs font-normal text-muted-foreground">Plan ended, business not public, or it left this category or place.</span></>
                      : new Date(placement.starts_at).getTime() <= now ? <StatusPill status="active" label="Live" /> : <StatusPill status="pending" label="Upcoming" />}
                  </span>
                </RowHeader>
                <Cell label="Category">{placement.category?.name ?? 'Any'}</Cell>
                <Cell label="Place">{placement.location?.name ?? 'Any'}</Cell>
                <Cell label="Runs">{formatDateTime(placement.starts_at)} – {formatDateTime(placement.ends_at)}</Cell>
                <Cell label="Label">{placement.label}</Cell>
                <Cell label="Payment">{placement.payment_reference ?? 'None recorded'}</Cell>
                <ActionsCell>
                  {placement.week === 'waiting' ? <a href="/admin/payments" className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">Open payments</a> : <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => { end.reset(); setEnding(placement) }} aria-label={`End featured place of ${placement.supplier.name}`}>End</Button>}
                </ActionsCell>
              </Row>
            ))}
          </DataTable>
        )}
      </section>
      <ReasonDialog
        open={ending !== null}
        title="End featured place"
        description={ending ? `${ending.supplier.name} leaves the featured strip now. Their normal results do not change. They are told, and they read this reason.${ending.week === 'booked' ? ' They paid for this week, so they can choose another one or ask for a refund.' : ending.week ? ' They paid for this week: refund the days they lose on the Payments page.' : ''}` : ''}
        label="Reason"
        maxLength={500}
        confirmLabel="End now"
        destructive
        pending={end.isPending}
        error={end.isError ? toApiError(end.error) : null}
        onConfirm={(reason) => ending && end.mutate({ placement: ending, reason })}
        onClose={() => setEnding(null)}
      />
    </AdminPage>
  )
}

export default AdminFeaturedPage
