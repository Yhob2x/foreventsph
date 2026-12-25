import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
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
import { toApiError } from '@/lib/api'
import { formatDateTime } from '@/lib/admin/format'
import { adminSpotlightKey, createSpotlight, endSpotlight, listSpotlight, type SpotlightPick } from '@/lib/admin/review-api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { toast } from '@/lib/toast'

const COLUMNS = [{ label: 'Business' }, { label: 'Kind' }, { label: 'Runs' }, { label: 'Actions', srOnly: true }]
const EMPTY = { supplier: null as PickedBusiness | null, kind: 'supplier_of_the_week' as SpotlightPick['kind'], starts_at: '', ends_at: '', reason: '' }
/** A datetime-local value is Manila wall time (UI_UX_GUIDELINES §16). */
const manila = (value: string) => `${value}:00+08:00`

/**
 * Editorial spotlight (recognition audit R-3): suppliers the team picks for the suppliers view, labeled "Editor's pick".
 * Never sold and open to every plan; at most 3 at once. The reason for each pick and each early end goes in the audit log.
 */
export function SpotlightSection() {
  const client = useQueryClient()
  const query = useQuery({ queryKey: adminSpotlightKey, queryFn: listSpotlight })
  const [form, setForm] = useState(EMPTY)
  const [ending, setEnding] = useState<SpotlightPick | null>(null)
  const set = (changes: Partial<typeof form>) => setForm((current) => ({ ...current, ...changes }))
  const refresh = () => {
    void client.invalidateQueries({ queryKey: adminSpotlightKey })
    void client.invalidateQueries({ queryKey: ['public-spotlight'] })
  }
  const create = useMutation({
    mutationFn: () => createSpotlight({ supplier: form.supplier?.slug ?? '', kind: form.kind, starts_at: manila(form.starts_at), ends_at: manila(form.ends_at), reason: form.reason.trim() }),
    onSuccess: (pick) => { setForm(EMPTY); toast(`${pick.supplier.name} is scheduled as ${pick.label.toLowerCase()}.`); refresh() },
  })
  const end = useMutation({
    mutationFn: ({ pick, reason }: { pick: SpotlightPick; reason: string }) => endSpotlight(pick.id, reason),
    onSuccess: (pick) => { setEnding(null); toast(`Ended the spotlight of ${pick.supplier.name}.`); refresh() },
  })
  const now = query.dataUpdatedAt

  return (
    <section aria-labelledby="spotlight-admin" className="grid gap-4">
      <div>
        <h2 id="spotlight-admin" className="text-lg font-semibold">Supplier spotlight</h2>
        <p className="mt-1 text-sm text-muted-foreground">Shows up to 3 suppliers as &quot;Editor&apos;s picks&quot; above the supplier list. Never sold, open to every plan, and it does not change search order.</p>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); create.mutate() }} aria-labelledby="spotlight-new" className="grid gap-4 rounded-lg border border-border p-4 sm:p-5">
        <h3 id="spotlight-new" className="font-semibold">Pick a supplier</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><BusinessPicker id="spotlight-business" value={form.supplier} onChange={(supplier) => { create.reset(); set({ supplier }) }} /></div>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Kind</span>
            <select value={form.kind} onChange={(event) => set({ kind: event.target.value as SpotlightPick['kind'] })} className={controlClass}>
              <option value="supplier_of_the_week">Supplier of the week</option>
              <option value="new_supplier">New supplier spotlight (published in the last 90 days)</option>
            </select>
          </label>
          <span className="hidden sm:block" />
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Starts (Manila time)</span>
            <Input type="datetime-local" required value={form.starts_at} onChange={(event) => set({ starts_at: event.target.value })} />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Ends (Manila time)</span>
            <Input type="datetime-local" required min={form.starts_at || undefined} value={form.ends_at} onChange={(event) => set({ ends_at: event.target.value })} />
          </label>
          <label className="grid gap-1.5 text-sm sm:col-span-2">
            <span className="font-medium">Why this supplier (audit log, not shown publicly)</span>
            <textarea required minLength={MIN_REASON} maxLength={2000} rows={2} value={form.reason} onChange={(event) => set({ reason: event.target.value })} className={textareaClass} />
          </label>
        </div>
        <FormAlert error={create.isError ? withFieldMessage(create.error) : null} />
        <div className="flex flex-wrap items-center gap-3"><Button type="submit" size="lg" className="h-11" aria-describedby="spotlight-needs" disabled={create.isPending || !form.supplier || form.reason.trim().length < MIN_REASON}>{create.isPending ? 'Saving…' : 'Schedule'}</Button><Needs id="spotlight-needs" items={[!form.supplier && 'choose a business', form.reason.trim().length < MIN_REASON && `write a reason (at least ${MIN_REASON} characters)`]} /></div>
      </form>

      {query.isPending && <SkeletonTable label="Loading spotlight…" columns={COLUMNS} rows={2} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && <EmptyState>No spotlight picks are live or scheduled.</EmptyState>}
      {query.data && query.data.length > 0 && (
        <DataTable caption="Live and upcoming spotlight picks" columns={COLUMNS}>
          {query.data.map((pick) => (
            <Row key={pick.id}>
              <RowHeader>
                <span className="grid gap-1">
                  <a href={`/suppliers/${pick.supplier.slug}`} target="_blank" rel="noreferrer" className="font-medium text-brand-strong underline">{pick.supplier.name}</a>
                  {pick.showing === false
                    ? <><StatusPill status="inactive" label="Not showing" /><span className="text-xs font-normal text-muted-foreground">The business is not public.</span></>
                    : new Date(pick.starts_at).getTime() <= now ? <StatusPill status="active" label="Live" /> : <StatusPill status="pending" label="Upcoming" />}
                </span>
              </RowHeader>
              <Cell label="Kind">{pick.label}</Cell>
              <Cell label="Runs">{formatDateTime(pick.starts_at)} – {formatDateTime(pick.ends_at)}</Cell>
              <ActionsCell>
                <Button size="sm" variant="outline" className={rowButtonClass} onClick={() => { end.reset(); setEnding(pick) }} aria-label={`End spotlight of ${pick.supplier.name}`}>End</Button>
              </ActionsCell>
            </Row>
          ))}
        </DataTable>
      )}
      <ReasonDialog
        open={ending !== null}
        title="End spotlight"
        description={ending ? `${ending.supplier.name} leaves Editor's picks now. Their place in the supplier list does not change.` : ''}
        label="Reason"
        confirmLabel="End now"
        destructive
        pending={end.isPending}
        error={end.isError ? toApiError(end.error) : null}
        onConfirm={(reason) => ending && end.mutate({ pick: ending, reason })}
        onClose={() => setEnding(null)}
      />
    </section>
  )
}
