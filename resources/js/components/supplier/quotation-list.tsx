import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonRows } from '@/components/skeletons'
import { ComesWithPro } from '@/components/supplier/comes-with-pro'
import { MakeQuotation, QuotationDialog } from '@/components/supplier/quotation-dialog'
import { SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { peso } from '@/lib/format/price'
import { withTime } from '@/lib/format/time'
import { manilaDate } from '@/lib/supplier/billing'
import { copyForNext, deleteQuotation, getQuotations, quotationPreviewUrl, quotationsKey, type Quotation, type QuotationInput } from '@/lib/supplier/quotations'

const nameOf = (item: Quotation) => item.customer_name ?? 'No customer name'

/** The saved quotations of a business (WP-4.8). Without Pro they can still be read and deleted. */
export function QuotationList({ business }: { business: { id: string; slug: string; status: string } }) {
  const client = useQueryClient()
  const query = useQuery({ queryKey: quotationsKey(business.id), queryFn: () => getQuotations(business.id) })
  const [open, setOpen] = useState<{ id: string | null; input: QuotationInput } | null>(null)
  const [viewing, setViewing] = useState<Quotation | null>(null)
  const [deleting, setDeleting] = useState<Quotation | null>(null)
  const remove = useMutation({ mutationFn: (id: string) => deleteQuotation(business.id, id), onSuccess: () => client.invalidateQueries({ queryKey: quotationsKey(business.id) }) })
  const items = query.data?.data ?? []
  const canUse = query.data?.meta.can_use ?? false
  const suspended = business.status === 'suspended'

  return (
    <SectionCard id="quotations" title="Quotations" description="A picture with your logo and prices, ready to send in a chat. foreventsPh deletes each one 12 months after its last change.">
      {query.isPending ? <SkeletonRows label="Loading quotations…" rows={2} />
        : !query.data ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
          : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">{items.length} quotation{items.length === 1 ? '' : 's'}</p>
                {!suspended && <MakeQuotation business={business} variant="default" />}
              </div>
              {!canUse && <div className="mt-2"><ComesWithPro linkOnly businessId={business.id} text={items.length ? 'Your plan does not include quotations now. You can still read and delete the ones you have.' : 'Save and download come with Pro.'} /></div>}
              {items.length > 0 && (
                <ul className="mt-2 divide-y divide-border">
                  {items.map((item) => (
                    <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="font-medium break-words">{nameOf(item)}</h3>
                        <p className="mt-1 text-sm break-words text-muted-foreground">{[item.event_name, withTime(item.event_date && manilaDate(item.event_date), item.event_time)].filter(Boolean).join(', ') || item.lines[0]?.description}</p>
                        <p className="mt-1 text-sm"><span className="font-semibold tabular-nums">{peso(item.total_amount)}</span>{item.updated_at && <span className="text-muted-foreground"> · changed {manilaDate(item.updated_at)}</span>}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1">
                        {canUse ? (
                          <>
                            <Button type="button" variant="outline" className="h-11" aria-label={`Open the quotation for ${nameOf(item)}`} onClick={() => { const { id, ...input } = item; setOpen({ id, input }) }}>Open</Button>
                            <Button type="button" variant="ghost" className="h-11" aria-label={`Copy the quotation for ${nameOf(item)} for another customer`} onClick={() => setOpen({ id: null, input: copyForNext(item) })}>Copy for another customer</Button>
                          </>
                        ) : <Button type="button" variant="outline" className="h-11" aria-label={`View the quotation for ${nameOf(item)}`} onClick={() => setViewing(item)}>View</Button>}
                        <Button type="button" variant="ghost" className="h-11 text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label={`Delete the quotation for ${nameOf(item)}`} onClick={() => { remove.reset(); setDeleting(item) }}>Delete</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {remove.isError && <div className="mt-3"><FormAlert error={toApiError(remove.error)} /></div>}
            </>
          )}

      {open && <QuotationDialog key={open.id ?? 'copy'} business={business} saved={{ ...open, canUse }} onClose={() => setOpen(null)} />}
      {viewing && (
        <Dialog open onOpenChange={(value) => { if (!value) setViewing(null) }}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Quotation for {nameOf(viewing)}</DialogTitle>
              <DialogDescription>Total {peso(viewing.total_amount)}. Downloading it comes with Pro.</DialogDescription>
            </DialogHeader>
            <img src={quotationPreviewUrl(business.id, viewing)} alt={`Quotation for ${nameOf(viewing)}: ${viewing.lines.map((line) => line.description).join(', ')}. Total ${peso(viewing.total_amount)}`} className="min-h-60 w-full rounded-md border border-border bg-muted" />
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this quotation?"
        description={deleting ? `The quotation for ${nameOf(deleting)}, ${peso(deleting.total_amount)}. This cannot be undone.` : ''}
        confirmLabel="Delete"
        onConfirm={() => { if (deleting) remove.mutate(deleting.id); setDeleting(null) }}
        onClose={() => setDeleting(null)}
      />
    </SectionCard>
  )
}
