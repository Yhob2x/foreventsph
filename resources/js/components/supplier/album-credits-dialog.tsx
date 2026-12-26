import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { fieldClass } from '@/components/supplier/field-class'
import { SkeletonRows } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import {
  creditsKey, getCredits, inviteCredit, removeCredit, searchCandidates,
  type AlbumCredit, type CreditCandidate,
} from '@/lib/supplier/collaborators-api'
import { listCategories, publicTaxonomyKeys } from '@/lib/taxonomy/public'

export const STATUS_LABEL: Record<AlbumCredit['status'], string> = { pending: 'Pending', accepted: 'Accepted', declined: 'Declined', removed: 'Removed' }
export const STATUS_CLASS: Record<AlbumCredit['status'], string> = {
  pending: 'bg-muted text-muted-foreground', accepted: 'bg-primary/10 text-primary', declined: 'bg-destructive/10 text-destructive', removed: 'bg-muted text-muted-foreground',
}

/**
 * Album credits (WP-2.17): the owner credits other suppliers who worked the event. A credit shows on the
 * album only after that supplier accepts; it never gives them any access to the album.
 */
export function AlbumCreditsDialog({ businessId, album, publicItems, onClose }: {
  businessId: string
  album: { id: string; title: string; visibility: 'visible' | 'hidden' }
  /** Public photos and videos in the album: credits show nowhere until there is one. */
  publicItems: number
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [category, setCategory] = useState('')
  const [roles, setRoles] = useState<Record<string, string>>({})
  // Search after a short pause so each keystroke is not a request.
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q.trim()), 300)
    return () => clearTimeout(timer)
  }, [q])
  const key = creditsKey(businessId, album.id)
  const credits = useQuery({ queryKey: key, queryFn: () => getCredits(businessId, album.id) })
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const searching = term.length >= 2 || category !== ''
  const results = useQuery({
    queryKey: ['supplier', 'business', businessId, 'credit-search', term, category],
    queryFn: () => searchCandidates(businessId, term, category || null),
    enabled: searching,
  })
  const refresh = () => queryClient.invalidateQueries({ queryKey: key })
  const invite = useMutation({
    mutationFn: (candidate: CreditCandidate) => inviteCredit(businessId, album.id, {
      supplier: candidate.id,
      role: roles[candidate.id]?.trim() || null,
      category: roles[candidate.id]?.trim() ? null : candidate.category?.slug ?? null,
    }),
    onSettled: refresh,
  })
  const remove = useMutation({ mutationFn: (credit: string) => removeCredit(businessId, album.id, credit), onSettled: refresh })
  const credited = new Set((credits.data ?? []).filter((c) => c.status === 'pending' || c.status === 'accepted').map((c) => c.supplier.id))

  return (
    <Dialog open onOpenChange={(isOpen) => { if (!isOpen) onClose() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Credit suppliers</DialogTitle>
          <DialogDescription>
            Name the suppliers who worked “{album.title}” with you. Each one is asked first; the credit shows on your album only after they accept. They cannot change your album.
          </DialogDescription>
        </DialogHeader>

        {(album.visibility === 'hidden' || publicItems === 0) && (
          // An accepted credit only shows on a public album with public work (UX audit 2026-12-24).
          <p role="note" className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-warning">
            {album.visibility === 'hidden'
              ? 'This album is hidden, so credits will not show anywhere. Turn on “Show this album on my public profile” in Edit album.'
              : 'This album has no public photo yet, so credits will not show anywhere. Add photos to it in Edit album first.'}
          </p>
        )}

        <section aria-labelledby="credits-current">
          <h3 id="credits-current" className="text-sm font-semibold">Credited</h3>
          {credits.isPending ? <div className="mt-2"><SkeletonRows label="Loading credits…" rows={1} avatar action /></div> : !credits.data ? <FormAlert error={toApiError(credits.error)} onRetry={() => void credits.refetch()} /> : credits.data.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">No one credited yet.</p>
          ) : (
            <ul className="mt-2 grid gap-2">
              {credits.data.map((credit) => (
                <li key={credit.id} className="flex items-center gap-3 rounded-lg border border-border p-2">
                  <Logo name={credit.supplier.name} url={credit.supplier.logo_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{credit.supplier.name}</span>
                    {credit.role && <span className="block truncate text-xs text-muted-foreground">{credit.role}</span>}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[credit.status]}`}>{STATUS_LABEL[credit.status]}</span>
                  <Button type="button" variant="outline" className="h-9" disabled={remove.isPending} onClick={() => remove.mutate(credit.id)} aria-label={`Remove ${credit.supplier.name}`}>Remove</Button>
                </li>
              ))}
            </ul>
          )}
          {remove.isError && <div className="mt-2"><FormAlert error={withFieldMessage(remove.error)} /></div>}
        </section>

        <section aria-labelledby="credits-add" className="mt-4">
          <h3 id="credits-add" className="text-sm font-semibold">Add a supplier</h3>
          <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
            <div>
              <Label htmlFor="credit-search" className="sr-only">Supplier name</Label>
              <Input id="credit-search" type="search" value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search by business name" className="h-11" />
            </div>
            <div>
              <Label htmlFor="credit-category" className="sr-only">Category</Label>
              <select id="credit-category" className={`h-11 ${fieldClass}`} value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>
                {categories.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </div>
          </div>
          {invite.isError && <div className="mt-2"><FormAlert error={withFieldMessage(invite.error)} /></div>}
          {searching && (results.isError && !results.data ? <div className="mt-2"><FormAlert error={toApiError(results.error)} onRetry={() => void results.refetch()} /></div> : results.isPending ? <div className="mt-2"><SkeletonRows label="Searching suppliers…" rows={2} avatar action /></div> : (
            <ul aria-label="Search results" className="mt-2 grid gap-2">
              {results.data?.length === 0 && <li className="text-sm text-muted-foreground">No public supplier matches.</li>}
              {results.data?.map((candidate) => (
                <li key={candidate.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-2">
                  <Logo name={candidate.name} url={candidate.logo_url} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{candidate.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{[candidate.category?.name, candidate.location].filter(Boolean).join(' · ')}</span>
                  </span>
                  {credited.has(candidate.id) ? <span className="text-xs font-semibold text-muted-foreground">Credited</span> : (
                    <>
                      <Label htmlFor={`role-${candidate.id}`} className="sr-only">Role of {candidate.name}</Label>
                      <Input id={`role-${candidate.id}`} maxLength={60} value={roles[candidate.id] ?? ''} onChange={(event) => setRoles({ ...roles, [candidate.id]: event.target.value })} placeholder={candidate.category?.name ?? 'Role'} className="h-9 w-36" />
                      <Button type="button" className="h-9" disabled={invite.isPending} onClick={() => invite.mutate(candidate)}>Invite</Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ))}
        </section>
      </DialogContent>
    </Dialog>
  )
}

export function Logo({ name, url, size = 'size-9' }: { name: string; url: string | null; size?: string }) {
  return (
    <span aria-hidden="true" className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full bg-foreground text-xs font-bold text-white`}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" className="size-full object-cover" /> : name.charAt(0).toUpperCase()}
    </span>
  )
}
