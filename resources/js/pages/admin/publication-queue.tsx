import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminBestOfKey, adminSuppliersKey, decideSupplier, getSupplierReview, listSuppliers, setCurated } from '@/lib/admin/review-api'

type Action = 'publish' | 'unpublish' | 'reject' | 'suspend' | 'reinstate'
const ACTION_LABEL: Record<Action, string> = { publish: 'Publish supplier', unpublish: 'Unpublish', reject: 'Reject submission', suspend: 'Suspend', reinstate: 'Reinstate' }

export function AdminPublicationQueuePage() {
  usePageTitle('Publication review')
  const client = useQueryClient()
  const [status, setStatus] = useState('pending_review')
  const [selected, setSelected] = useState<string | null>(null)
  const query = useQuery({ queryKey: [...adminSuppliersKey, status], queryFn: () => listSuppliers(status) })
  const detail = useQuery({ queryKey: [...adminSuppliersKey, 'detail', selected], queryFn: () => getSupplierReview(selected!), enabled: !!selected })
  const decision = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: Action; reason?: string }) =>
      decideSupplier(id, action, reason),
    onSuccess: () => { void client.invalidateQueries({ queryKey: adminSuppliersKey }) },
  })

  // "Best of foreventsPh" pick per publicly visible photo (WP-2.4).
  const curate = useMutation({
    mutationFn: ({ id, curated }: { id: string; curated: boolean }) => setCurated(id, curated),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: adminSuppliersKey })
      void client.invalidateQueries({ queryKey: adminBestOfKey })
    },
  })

  // The decision opens an inline dialog; the API requires a reason for everything but publish.
  const [pending, setPending] = useState<{ id: string; action: Action } | null>(null)
  const [reason, setReason] = useState('')
  const needsReason = pending ? pending.action !== 'publish' : false
  const act = (id: string, action: Action) => {
    setReason('')
    decision.reset()
    setPending({ id, action })
  }
  const confirm = (event: FormEvent) => {
    event.preventDefault()
    if (!pending || (needsReason && reason.trim().length < 5)) return
    decision.mutate({ ...pending, reason: reason.trim() || undefined }, { onSuccess: () => setPending(null) })
  }

  return (
    <div className="grid gap-6 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Publication review</h1>
        <p className="mt-1 text-sm text-muted-foreground">Review business profiles before they appear publicly. Publication is independent of verification.</p>
      </header>
      <label className="grid max-w-xs gap-1.5 text-sm">
        <span className="font-medium">Publication status</span>
        <select value={status} onChange={(event) => setStatus(event.target.value)} className="h-11 rounded-md border border-input bg-background px-3">
          <option value="pending_review">Pending review</option>
          <option value="published">Published</option>
          <option value="unpublished">Unpublished</option>
          <option value="rejected">Rejected</option>
          <option value="suspended">Suspended</option>
        </select>
      </label>
      {decision.isError && !pending && <FormAlert error={toApiError(decision.error)} />}
      {query.isPending && <p className="text-sm text-muted-foreground">Loading suppliers…</p>}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data?.data.length === 0 && <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No suppliers in this queue.</p>}
      {query.data && query.data.data.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[850px] text-sm">
            <thead className="bg-muted text-left"><tr>
              <th className="px-4 py-3 font-medium">Business</th><th className="px-4 py-3 font-medium">Category / area</th>
              <th className="px-4 py-3 text-right font-medium">Profile</th><th className="px-4 py-3 font-medium">Verification</th>
              <th className="px-4 py-3 font-medium">Submitted</th><th className="px-4 py-3 font-medium">Actions</th>
            </tr></thead>
            <tbody>
              {query.data.data.map((item) => (
                <tr key={item.id} className="border-t border-border align-top">
                  <th scope="row" className="px-4 py-3 text-left">
                    <p className="font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{item.slug}</p>
                    <p className="text-xs text-muted-foreground capitalize">{item.status.replaceAll('_', ' ')}</p>
                  </th>
                  <td className="px-4 py-3"><p>{item.categories.join(', ') || 'No categories'}</p><p className="text-xs text-muted-foreground">{item.base_location ?? 'No base location'}</p></td>
                  <td className="px-4 py-3 text-right tabular-nums">{item.completeness_score}%</td>
                  <td className="px-4 py-3 capitalize">{item.verification_status.replaceAll('_', ' ')}</td>
                  <td className="px-4 py-3 text-muted-foreground">{item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => setSelected(item.id)}>Inspect profile</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && (
        <section className="grid gap-4 rounded-lg border border-border p-4 sm:p-5">
          {detail.isPending && <p className="text-sm text-muted-foreground">Loading supplier profile…</p>}
          {detail.isError && <FormAlert error={toApiError(detail.error)} />}
          {detail.data && <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-xl font-semibold">{detail.data.name}</h2><p className="text-sm text-muted-foreground">{detail.data.slug} · {detail.data.base_location ?? 'No base location'}</p></div>
              <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
            </div>
            <p className="text-sm">{detail.data.description || 'No business description provided.'}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md bg-muted/40 p-3 text-sm"><strong>Categories</strong><p className="mt-1">{detail.data.categories.join(', ') || 'None'}</p><strong className="mt-3 block">Event types</strong><p>{detail.data.event_types.join(', ') || 'None'}</p></div>
              <div className="rounded-md bg-muted/40 p-3 text-sm"><strong>Contact and links</strong><p className="mt-1">{detail.data.public_email || 'No public email'}</p><p>{detail.data.public_phone || 'No public phone'}</p>{detail.data.website_url && <a className="text-primary underline" href={detail.data.website_url} target="_blank" rel="noopener noreferrer">Website</a>}</div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <p className="text-sm">Services: <strong>{detail.data.services.length}</strong></p><p className="text-sm">Packages: <strong>{detail.data.packages.length}</strong></p><p className="text-sm">Photos: <strong>{detail.data.portfolio.length}</strong></p>
            </div>
            <div>
              <h3 className="font-medium">Photos</h3>
              {curate.isError && <FormAlert error={toApiError(curate.error)} />}
              {detail.data.portfolio.length === 0 ? <p className="text-sm text-muted-foreground">No photos uploaded.</p> : (
                <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                  {detail.data.portfolio.map((photo, index) => (
                    <li key={photo.id ?? index} className="text-xs text-muted-foreground">
                      <div className="aspect-[4/3] overflow-hidden rounded bg-muted">
                        {photo.thumb_url
                          ? <img src={photo.thumb_url} alt={photo.alt_text ?? photo.caption ?? 'Portfolio photo'} loading="lazy" decoding="async" className="size-full object-cover" />
                          : <span className="flex size-full items-center justify-center">{photo.processing_status === 'failed' ? 'Processing failed' : 'Processing'}</span>}
                      </div>
                      <p className="mt-1 truncate">{photo.caption || 'No caption'}</p>
                      {photo.visibility !== 'visible' && <p className="capitalize">{photo.visibility.replaceAll('_', ' ')}</p>}
                      {photo.id && photo.publicly_visible && (
                        <Button size="sm" variant={photo.curated ? 'default' : 'outline'} className="mt-1 w-full" aria-pressed={photo.curated}
                          disabled={curate.isPending} onClick={() => curate.mutate({ id: photo.id!, curated: !photo.curated })}>
                          {photo.curated ? 'In Best of' : 'Add to Best of'}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div><h3 className="font-medium">Services</h3>{detail.data.services.map((service) => <p key={service.name} className="text-sm text-muted-foreground">{service.name} {service.is_active ? '' : '(inactive)'}</p>)}</div>
              <div><h3 className="font-medium">Packages</h3>{detail.data.packages.map((pkg) => <p key={pkg.name} className="text-sm text-muted-foreground">{pkg.name} · {pkg.price_type}</p>)}</div>
            </div>
            {detail.data.status_reason && <p className="text-sm text-muted-foreground">Previous decision: {detail.data.status_reason}</p>}
            <div className="flex flex-wrap gap-2 border-t border-border pt-4">
              {detail.data.status === 'pending_review' && <>
                <Button disabled={decision.isPending} onClick={() => act(detail.data!.id, 'publish')}>Publish supplier</Button>
                <Button variant="destructive" disabled={decision.isPending} onClick={() => act(detail.data!.id, 'reject')}>Reject submission</Button>
              </>}
              {detail.data.status === 'published' && <Button variant="outline" disabled={decision.isPending} onClick={() => act(detail.data!.id, 'unpublish')}>Unpublish</Button>}
              {['published', 'unpublished', 'pending_review'].includes(detail.data.status) && <Button variant="destructive" disabled={decision.isPending} onClick={() => act(detail.data!.id, 'suspend')}>Suspend</Button>}
              {detail.data.status === 'suspended' && <Button variant="outline" disabled={decision.isPending} onClick={() => act(detail.data!.id, 'reinstate')}>Reinstate</Button>}
            </div>
          </>}
        </section>
      )}
      <Dialog open={!!pending} onOpenChange={(open) => { if (!open) setPending(null) }}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={confirm} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{pending ? ACTION_LABEL[pending.action] : ''}</DialogTitle>
              <DialogDescription>{needsReason ? 'The supplier sees this reason. Use at least 5 characters.' : 'Add an optional note for the audit log.'}</DialogDescription>
            </DialogHeader>
            <label className="grid gap-1.5 text-sm font-medium">
              {needsReason ? 'Reason' : 'Note (optional)'}
              <textarea value={reason} onChange={(event) => setReason(event.target.value)} required={needsReason} minLength={needsReason ? 5 : undefined} maxLength={2000} rows={4} className="rounded-md border border-input bg-background px-3 py-2 font-normal outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30" />
            </label>
            {decision.isError && <FormAlert error={toApiError(decision.error)} />}
            <DialogFooter>
              <Button type="button" variant="outline" size="lg" onClick={() => setPending(null)}>Cancel</Button>
              <Button type="submit" size="lg" variant={pending && ['reject', 'suspend'].includes(pending.action) ? 'destructive' : 'default'} disabled={decision.isPending || (needsReason && reason.trim().length < 5)}>
                {decision.isPending ? 'Saving…' : 'Confirm'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default AdminPublicationQueuePage
