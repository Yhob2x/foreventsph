import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { adminSuppliersKey, decideSupplier, getSupplierReview, listSuppliers } from '@/lib/admin/review-api'

export function AdminPublicationQueuePage() {
  usePageTitle('Publication review')
  const client = useQueryClient()
  const [status, setStatus] = useState('pending_review')
  const [selected, setSelected] = useState<string | null>(null)
  const query = useQuery({ queryKey: [...adminSuppliersKey, status], queryFn: () => listSuppliers(status) })
  const detail = useQuery({ queryKey: [...adminSuppliersKey, 'detail', selected], queryFn: () => getSupplierReview(selected!), enabled: !!selected })
  const decision = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'publish' | 'unpublish' | 'reject' | 'suspend' | 'reinstate'; reason?: string }) =>
      decideSupplier(id, action, reason),
    onSuccess: () => { void client.invalidateQueries({ queryKey: adminSuppliersKey }) },
  })

  function act(id: string, action: 'publish' | 'unpublish' | 'reject' | 'suspend' | 'reinstate') {
    const needsReason = ['unpublish', 'reject', 'suspend', 'reinstate'].includes(action)
    const note = needsReason ? window.prompt('Enter the reason for this action (minimum 5 characters):') : undefined
    if (needsReason && (!note || note.trim().length < 5)) return
    if (!window.confirm('Confirm ' + action.replaceAll('_', ' ') + ' for this supplier?')) return
    decision.mutate({ id, action, reason: note?.trim() })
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
      {decision.isError && <FormAlert error={toApiError(decision.error)} />}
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
              <p className="text-sm">Services: <strong>{detail.data.services.length}</strong></p><p className="text-sm">Packages: <strong>{detail.data.packages.length}</strong></p><p className="text-sm">Portfolio: <strong>{detail.data.portfolio.length}</strong></p>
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
    </div>
  )
}

export default AdminPublicationQueuePage
