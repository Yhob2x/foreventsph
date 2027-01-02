import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState, Pagination } from '@/components/admin/list-states'
import { SkeletonPanel, SkeletonTable, Updating } from '@/components/skeletons'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { SharedContacts } from '@/components/admin/shared-contacts'
import { AutomaticPublication } from '@/components/admin/system-attention'
import { StatusPill } from '@/components/admin/status-badge'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { QueueSearch } from '@/components/admin/queue-search'
import { useSearchParams } from '@/hooks/use-search-params'
import { isFirstLoad } from '@/lib/keep-previous'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { formatDate, humanize } from '@/lib/admin/format'
import {
  adminBestOfKey, adminSuppliersKey, decideSupplier, getSupplierReview, listSuppliers, moderateOffering, moderatePhoto, setBadgeRevoked, setCurated,
  type SupplierFilters, type SupplierReviewDetail, type SupplierReviewItem,
} from '@/lib/admin/review-api'
import { reviewRequestsKey } from '@/lib/admin/review-requests-api'
import { messengerUrl } from '@/lib/supplier/messenger-url'
import { leaveQueue, nextInQueue, useListParams } from '@/lib/admin/use-list-params'
import { packagePrice } from '@/lib/format/price'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

type Action = 'publish' | 'unpublish' | 'reject' | 'suspend' | 'reinstate' | 'reinstate_publish'
const ACTION: Record<Action, { label: string; text: string; done: string }> = {
  publish: { label: 'Publish supplier', text: 'The profile becomes public and customers can contact the business. The supplier is told. You can add a note for the audit log.', done: 'Supplier published.' },
  unpublish: { label: 'Unpublish', text: 'The profile goes offline. Direct links to its photos still open; Suspend stops those too. The supplier reads this reason and can ask for a review, so do not name who reported it.', done: 'Supplier unpublished.' },
  reject: { label: 'Reject submission', text: 'The supplier reads this reason, so say what to change before they submit again.', done: 'Submission rejected.' },
  suspend: { label: 'Suspend', text: 'The whole profile goes offline and cannot be edited. The supplier reads this reason and can ask for a review, so do not name who reported it.', done: 'Supplier suspended.' },
  reinstate: { label: 'Reinstate', text: 'The suspension is lifted. The profile stays offline until you publish it. The supplier reads this reason, so do not name who reported it.', done: 'Supplier reinstated, but still offline. Publish it to put it back.' },
  reinstate_publish: { label: 'Reinstate and publish', text: 'The suspension is lifted and the profile is public again right away. The supplier is told. Only admins see this reason.', done: 'Supplier reinstated and published.' },
}
const STATUSES = [
  ['pending_review', 'Pending review'], ['all', 'All'], ['draft', 'Draft'], ['published', 'Published'],
  ['unpublished', 'Unpublished'], ['rejected', 'Rejected'], ['suspended', 'Suspended'],
] as const
/** The directory opens on every status. */
const ALL_FIRST = [STATUSES[1], STATUSES[0], ...STATUSES.slice(2)]
const COLUMNS = [
  { label: 'Business' }, { label: 'Category' }, { label: 'Base town' }, { label: 'Profile', align: 'right' as const },
  { label: 'Verification' }, { label: 'Submitted' }, { label: 'Actions', srOnly: true },
]

function Facts({ title, items }: { title: string; items: ReactNode[] }) {
  const shown = items.filter(Boolean)
  return (
    <div className="text-sm">
      <h3 className="font-semibold">{title}</h3>
      {shown.length === 0
        ? <p className="mt-1 text-muted-foreground">None</p>
        : <ul className="mt-1 grid gap-0.5 break-words">{shown.map((item, index) => <li key={index}>{item}</li>)}</ul>}
    </div>
  )
}

/** A service or package with its public text. */
const offer = (title: string, description: string | null, action: ReactNode) => <>{title}{action}{description && <span className="mb-1 block whitespace-pre-line text-muted-foreground">{description}</span>}</>

/** What one Remove or Restore is about. */
type Item = Parameters<typeof moderateOffering>[1] & { name: string }

/** One supplier's submission: everything an admin needs to decide, with the decision at the end. */
function SupplierReview({ data, busy, onAct }: { data: SupplierReviewDetail; busy: boolean; onAct: (action: Action) => void }) {
  const client = useQueryClient()
  // "Best of foreventsPh" pick per publicly visible photo (WP-2.4).
  const curate = useMutation({
    mutationFn: ({ id, curated }: { id: string; curated: boolean }) => setCurated(id, curated),
    onSuccess: (_, { curated }) => toast(curated ? 'Added to Best of foreventsPh.' : 'Taken out of Best of foreventsPh.'),
    // Also after a refusal: another admin may have changed it already.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminSuppliersKey })
      void client.invalidateQueries({ queryKey: adminBestOfKey })
    },
  })
  // Take one photo down, or undo that (M33).
  const [photo, setPhoto] = useState<{ id: string; caption: string | null; action: 'remove' | 'restore' } | null>(null)
  const moderate = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'remove' | 'restore'; reason: string }) => moderatePhoto(id, action, reason),
    onSuccess: (_, { action }) => {
      setPhoto(null)
      toast(action === 'remove' ? 'Photo removed. The supplier is told.' : 'Photo restored. The supplier is told.')
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminSuppliersKey })
      void client.invalidateQueries({ queryKey: adminBestOfKey })
      void client.invalidateQueries({ queryKey: reviewRequestsKey })
    },
  })
  // One package, service, logo or cover (WP-9.33).
  const [item, setItem] = useState<Item | null>(null)
  const moderateItem = useMutation({
    mutationFn: ({ item, reason }: { item: Item; reason: string }) => moderateOffering(data.id, item, reason),
    onSuccess: (_, { item }) => {
      setItem(null)
      toast(`${item.name} ${item.restore ? 'is back online' : 'is offline'}. The supplier is told.`)
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminSuppliersKey })
      void client.invalidateQueries({ queryKey: reviewRequestsKey })
    },
  })
  const itemButton = (next: Item) => (
    <Button size="sm" variant="outline" className="mx-2 my-1 h-11 px-2 md:h-7" aria-label={`${next.restore ? 'Restore' : 'Remove'} ${next.name}`} onClick={() => { moderateItem.reset(); setItem(next) }}>{next.restore ? 'Restore' : 'Remove'}</Button>
  )
  /** A hidden one is already offline, so there is nothing to remove. */
  const offerButton = (kind: 'packages' | 'services', one: { id?: string; name: string; removed?: boolean; is_active?: boolean }) =>
    one.id && (one.removed || one.is_active !== false) ? itemButton({ kind, id: one.id, name: one.name, restore: one.removed }) : null
  const offerState = (one: { removed?: boolean; is_active?: boolean }) => one.removed ? ' (taken offline)' : one.is_active === false ? ' (hidden)' : ''
  // Remove a badge, or give it back, with a reason (recognition audit R-2, D-7).
  const [badge, setBadge] = useState<{ key: string; label: string; revoked: boolean } | null>(null)
  const revoke = useMutation({
    mutationFn: ({ key, revoked, reason }: { key: string; revoked: boolean; reason: string }) => setBadgeRevoked(data.id, key, revoked, reason),
    onSuccess: (_, { revoked }) => {
      setBadge(null)
      toast(revoked ? 'Badge removed. The supplier is told.' : 'Badge restored. The supplier is told.')
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminSuppliersKey })
      void client.invalidateQueries({ queryKey: reviewRequestsKey })
    },
  })
  // A review request about one photo links to it (O-05).
  const [params] = useSearchParams()
  const asked = params.get('photo')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  const hidden = data.missing_for_visibility.length > 0
  const messenger = messengerUrl(data.facebook_url ?? '')
  const links = ([['Website', data.website_url], ['Facebook', data.facebook_url], ['Instagram', data.instagram_url], ['TikTok', data.tiktok_url]] as const).filter(([, url]) => url)

  return (
    <div className="grid grid-cols-1 gap-6 rounded-lg border border-border p-4 sm:p-6">
      <div>
        {(data.cover_url || data.logo_url) && (
          <div className="mb-4 flex flex-wrap items-end gap-4">
            {data.logo_url && <figure><img src={data.logo_url} alt={`Logo of ${data.name}`} className="size-24 rounded border border-border object-cover" /><figcaption className="mt-1 text-xs text-muted-foreground">Logo{itemButton({ kind: 'logo', name: 'Logo' })}</figcaption></figure>}
            {data.cover_url && <figure className="min-w-0"><img src={data.cover_url} alt={`Cover photo of ${data.name}`} className="h-24 max-w-full rounded border border-border object-cover" /><figcaption className="mt-1 text-xs text-muted-foreground">Cover photo{itemButton({ kind: 'cover', name: 'Cover photo' })}</figcaption></figure>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <h2 ref={heading} tabIndex={-1} className="mr-1 text-xl font-semibold outline-none">{data.name}</h2>
          {hidden ? <StatusPill status="pending" label="Published, not visible" /> : <StatusPill status={data.status} />}
          <StatusPill status={data.verification_status} label={`Verification: ${humanize(data.verification_status).toLowerCase()}`} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{data.slug} · {data.base_location ?? 'No base location'} · Profile {data.completeness_score}% complete</p>
        {hidden && <p className="mt-3 text-sm font-medium text-warning">Customers cannot see this profile. It still needs {data.missing_for_visibility.join(', ')}.</p>}
        <SharedContacts items={data.shared_contacts} />
        {data.tagline && <p className="mt-3 font-medium">{data.tagline}</p>}
        <p className="mt-3 max-w-prose text-sm break-words whitespace-pre-line">{data.description || 'No business description provided.'}</p>
        {data.paused && <p className="mt-3 text-sm font-medium">The owner paused this profile and can put it back online. Unpublish it to stop that.</p>}
        {data.status_reason && <p className="mt-3 text-sm break-words"><span className="font-medium">Previous decision:</span> {data.status_reason}</p>}
      </div>

      <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-2 xl:grid-cols-3">
        <Facts title="Categories" items={data.categories} />
        <Facts title="Event types" items={data.event_types} />
        <Facts title="Address" items={[data.address_line]} />
        <Facts title="Service areas" items={data.service_areas} />
        <Facts title="People" items={data.members.map((member) => <>
          <Link href={`/admin/users?q=${encodeURIComponent(member.id)}`} className="inline-flex min-h-11 items-center text-brand-strong underline md:min-h-6">{member.name}</Link>
          <span className="block text-muted-foreground">{humanize(member.role)}{member.account_status !== 'active' && `, account ${humanize(member.account_status).toLowerCase()}`} · <span className="break-all">{member.email}</span></span>
        </>)} />
        <div className="text-sm">
          <h3 className="font-semibold">Contact and links</h3>
          <p className="mt-1 break-words">{data.public_email || 'No public email'}</p>
          <p>{data.public_phone || 'No public phone'}</p>
          {links.length > 0 && (
            <p className="flex flex-wrap gap-x-4">
              {links.map(([label, url]) => <a key={label} className="inline-flex min-h-11 items-center text-brand-strong underline md:min-h-6" href={url!} target="_blank" rel="noopener noreferrer">{label}</a>)}
            </p>
          )}
        </div>
        <Facts title={`Services (${data.services.length})`} items={data.services.map((service) => offer(`${service.name}${offerState(service)}`, service.description, offerButton('services', service)))} />
        <Facts title={`Packages (${data.packages.length})`} items={data.packages.map((one) => offer(`${one.name} · ${packagePrice(one)}${offerState(one)}`, one.description, offerButton('packages', one)))} />
      </div>

      <div className="border-t border-border pt-5">
        <h3 className="font-semibold">Photos ({data.portfolio.length})</h3>
        {curate.isError && <div className="mt-3"><FormAlert error={toApiError(curate.error)} /></div>}
        {data.portfolio.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">No photos uploaded.</p> : (
          <ul className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
            {data.portfolio.map((photo, index) => (
              <li key={photo.id ?? index} className={cn('flex flex-col text-sm', asked && photo.id === asked && 'rounded outline-2 outline-offset-4 outline-brand')}>
                {asked && photo.id === asked && <p className="mb-1 font-semibold">Review requested</p>}
                <div className="aspect-[4/3] overflow-hidden rounded bg-muted">
                  {photo.thumb_url
                    ? <a href={photo.variants.large?.url ?? photo.thumb_url} target="_blank" rel="noreferrer" className="block size-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring" title="Open the large photo">
                        <img src={photo.thumb_url} alt={photo.alt_text ?? photo.caption ?? 'Portfolio photo'} loading="lazy" decoding="async" className="size-full object-cover" />
                      </a>
                    : <span className="flex size-full items-center justify-center text-xs text-muted-foreground">{photo.moderation_status === 'removed' ? 'Removed' : photo.type === 'video_link' ? 'Video' : photo.processing_status === 'failed' ? 'Processing failed' : photo.processing_status === 'ready' ? 'No preview' : 'Processing'}</span>}
                </div>
                <p className="mt-1.5 break-words text-muted-foreground">{photo.caption || 'No caption'}</p>
                {photo.video_url && <a href={photo.video_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-brand-strong underline md:min-h-6">Watch the video</a>}
                {photo.visibility !== 'visible' && <StatusPill status={photo.visibility} />}
                {photo.id && photo.publicly_visible && (
                  <Button size="sm" variant={photo.curated ? 'default' : 'outline'} className="mt-2 h-11 w-full px-2 md:h-8" aria-pressed={photo.curated}
                    disabled={curate.isPending} onClick={() => curate.mutate({ id: photo.id!, curated: !photo.curated })}>
                    {photo.curated ? 'In Best of' : 'Add to Best of'}
                  </Button>
                )}
                {photo.id && (photo.moderation_status === 'removed' || photo.type === 'video_link' || photo.processing_status === 'ready') && (
                  <Button size="sm" variant="outline" className="mt-2 h-11 w-full px-2 md:h-8" aria-label={`${photo.moderation_status === 'removed' ? 'Restore' : 'Remove'} ${photo.caption || `item ${index + 1}`}`}
                    onClick={() => { moderate.reset(); setPhoto({ id: photo.id!, caption: photo.caption, action: photo.moderation_status === 'removed' ? 'restore' : 'remove' }) }}>
                    {photo.moderation_status === 'removed' ? 'Restore' : 'Remove'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-border pt-5">
        <h3 className="font-semibold">Badges</h3>
        <p className="mt-1 text-sm text-muted-foreground">Earned from the profile&apos;s data. Remove one only when it misleads customers; the supplier reads your reason.</p>
        <ul className="mt-3 grid gap-2 text-sm">
          {data.badges.map((item) => (
            <li key={item.key} className="flex flex-wrap items-center gap-2">
              <span className="min-w-40 font-medium">{item.label}</span>
              <StatusPill status={item.revoked ? 'removed' : item.earned ? 'earned' : 'not_earned'} label={item.revoked ? 'Removed by admin' : item.earned ? 'Earned' : 'Not earned'} />
              {item.revocable && (item.earned || item.revoked) && (
                <Button size="sm" variant="outline" className="h-11 md:h-8" aria-label={`${item.revoked ? 'Restore' : 'Remove'} badge ${item.label}`}
                  onClick={() => { revoke.reset(); setBadge({ key: item.key, label: item.label, revoked: item.revoked }) }}>
                  {item.revoked ? 'Restore' : 'Remove'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>

      {/* A link can name anyone, so a person has to look (WP-9.11). A personal profile is fine since WP-9.12. */}
      {messenger && ['pending_review', 'unpublished', 'suspended'].includes(data.status) && (
        <div className="border-t border-border pt-5 text-sm">
          <h3 className="font-semibold">Before you publish: does this Facebook belong to the business?</h3>
          <p className="mt-1 max-w-prose text-muted-foreground">Open both links. They must show this business or the person who runs it. If they show someone else, do not publish it: the supplier must add their own link first.</p>
          <p className="flex flex-wrap gap-x-4">
            <a className="inline-flex min-h-11 items-center text-brand-strong underline md:min-h-6" href={data.facebook_url!} target="_blank" rel="noopener noreferrer">Open the Facebook link</a>
            <a className="inline-flex min-h-11 items-center text-brand-strong underline md:min-h-6" href={messenger} target="_blank" rel="noopener noreferrer">Open the Messenger chat</a>
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-t border-border pt-5">
        {data.status === 'pending_review' && <>
          <Button size="lg" disabled={busy} onClick={() => onAct('publish')}>Publish supplier</Button>
          <Button size="lg" variant="destructive" disabled={busy} onClick={() => onAct('reject')}>Reject submission</Button>
        </>}
        {/* An unpublished or reinstated business cannot resubmit itself; only an admin brings it back (BR-002). */}
        {data.status === 'unpublished' && !data.paused && <Button size="lg" disabled={busy} onClick={() => onAct('publish')}>Publish supplier</Button>}
        {(data.status === 'published' || data.paused) && <Button size="lg" variant="outline" disabled={busy} onClick={() => onAct('unpublish')}>Unpublish</Button>}
        {['published', 'unpublished', 'pending_review'].includes(data.status) && <Button size="lg" variant="destructive" disabled={busy} onClick={() => onAct('suspend')}>Suspend</Button>}
        {data.status === 'suspended' && <>
          <Button size="lg" disabled={busy} onClick={() => onAct('reinstate_publish')}>Reinstate and publish</Button>
          <Button size="lg" variant="outline" disabled={busy} onClick={() => onAct('reinstate')}>Reinstate only</Button>
        </>}
      </div>
      <ReasonDialog
        open={photo !== null}
        title={photo?.action === 'restore' ? 'Restore item' : 'Remove item'}
        description={<>
          <span className="mb-1 block font-medium text-foreground">{data.name}{photo?.caption && `: ${photo.caption}`}</span>
          {photo?.action === 'restore'
            ? 'It shows again on the profile and in the feed, unless the supplier hid it. The supplier is told. Only admins see this reason.'
            : 'It disappears from the profile and the feed. You can restore it. The supplier reads this reason and can ask for a review, so do not name who reported it.'}
        </>}
        label="Reason"
        confirmLabel={photo?.action === 'restore' ? 'Restore' : 'Remove'}
        destructive={photo?.action === 'remove'}
        pending={moderate.isPending}
        error={moderate.isError ? toApiError(moderate.error) : null}
        onConfirm={(reason) => photo && moderate.mutate({ id: photo.id, action: photo.action, reason })}
        onClose={() => setPhoto(null)}
      />
      <ReasonDialog
        open={item !== null}
        title={item?.restore ? 'Restore item' : 'Remove item'}
        description={<>
          <span className="mb-1 block font-medium text-foreground">{data.name}: {item?.name}</span>
          {item?.restore ? 'Customers see it again. The supplier is told. Only admins see this reason.'
            : item?.kind === 'logo' || item?.kind === 'cover' ? 'The image is deleted. The supplier can upload another one. The supplier reads this reason, so do not name who reported it.'
              : 'Customers no longer see it, and the supplier cannot show it again until you restore it. The supplier reads this reason and can ask for a review, so do not name who reported it.'}
        </>}
        label="Reason"
        confirmLabel={item?.restore ? 'Restore' : 'Remove'}
        destructive={!item?.restore}
        pending={moderateItem.isPending}
        error={moderateItem.isError ? toApiError(moderateItem.error) : null}
        onConfirm={(reason) => item && moderateItem.mutate({ item, reason })}
        onClose={() => setItem(null)}
      />
      <ReasonDialog
        open={badge !== null}
        title={badge?.revoked ? 'Restore badge' : 'Remove badge'}
        description={<>
          <span className="mb-1 block font-medium text-foreground">{data.name}: {badge?.label}</span>
          {badge?.revoked ? 'The badge shows again whenever the profile meets its rule.' : 'The badge stops showing on the profile and cards, even while the profile meets its rule. You can restore it.'}
          {badge?.revoked ? ' The supplier is told. Only admins see this reason.' : ' The supplier reads this reason and can ask for a review, so do not name who reported it.'}
        </>}
        label="Reason"
        confirmLabel={badge?.revoked ? 'Restore' : 'Remove'}
        destructive={!badge?.revoked}
        pending={revoke.isPending}
        error={revoke.isError ? toApiError(revoke.error) : null}
        onConfirm={(reason) => badge && revoke.mutate({ key: badge.key, revoked: !badge.revoked, reason })}
        onClose={() => setBadge(null)}
      />
    </div>
  )
}

const VERIFICATION = ['not_submitted', 'pending', 'needs_info', 'verified', 'rejected', 'revoked']

/** `directory`: every business with filters (WP-9.33), instead of those waiting for review. */
export function AdminPublicationQueuePage({ directory = false }: { directory?: boolean }) {
  usePageTitle(directory ? 'Suppliers' : 'Publication review')
  const client = useQueryClient()
  const { params, page, change, filter } = useListParams()
  const status = params.get('status') ?? (directory ? 'all' : 'pending_review')
  const q = params.get('q') ?? ''
  const selected = params.get('open')
  // Without a search the key is the one of useAdminQueues, so the data is shared.
  const narrowed: SupplierFilters = directory ? Object.fromEntries((['category', 'location', 'plan', 'verification'] as const).flatMap((key) => (params.get(key) ? [[key, params.get(key)!]] : []))) : {}
  const isNarrowed = !!q || Object.keys(narrowed).length > 0
  const filters: Parameters<typeof listSuppliers> = Object.keys(narrowed).length > 0 ? [status, page, q, narrowed] : q ? [status, page, q] : [status, page]
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, enabled: directory })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, enabled: directory })
  const listKey = [...adminSuppliersKey, 'list', ...filters]
  const query = useQuery({ queryKey: listKey, queryFn: () => listSuppliers(...filters), placeholderData: keepPreviousData })
  const detail = useQuery({ queryKey: [...adminSuppliersKey, 'detail', selected], queryFn: () => getSupplierReview(selected!), enabled: !!selected })

  // The decision opens a dialog; the API requires a reason for everything but publish.
  const [pending, setPending] = useState<{ id: string; name: string; action: Action; seen: { name: string; facebook_url: string | null } } | null>(null)
  const decision = useMutation({
    mutationFn: ({ id, action, reason, seen }: { id: string; name: string; action: Action; reason?: string; seen: { name: string; facebook_url: string | null } }) => decideSupplier(id, action, reason, seen),
    onSuccess: (_, { id, name, action }) => {
      setPending(null)
      // Working through the queue: go on with the next business. Elsewhere stay on the record and its new status.
      const queue = status === 'pending_review' ? leaveQueue<SupplierReviewItem>(client, listKey, id) : null
      if (queue) change(queue.next ? { open: queue.next.id, photo: '' } : { open: '', photo: '', page: '' }, { replace: true })
      toast(`${name}: ${ACTION[action].done}${queue ? nextInQueue(queue.next?.name, queue.left) : ''}`)
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: adminSuppliersKey })
      // Undoing a decision closes its review request (BR-317).
      void client.invalidateQueries({ queryKey: reviewRequestsKey })
    },
  })
  const act = (action: Action) => {
    if (!detail.data) return
    decision.reset()
    setPending({ id: detail.data.id, name: detail.data.name, action, seen: { name: detail.data.name, facebook_url: detail.data.facebook_url } })
  }

  return (
    <AdminPage
      title={directory ? 'Suppliers' : 'Publication review'}
      intro={directory ? 'Every business on foreventsPh, whatever its status.' : 'Review business profiles before they appear publicly. Publication is independent of verification.'}
      actions={selected && <Button variant="outline" className="h-11" onClick={() => change({ open: '', photo: '' })}>Back to list</Button>}
    >
      {selected ? (
        <>
          {detail.isPending && <SkeletonPanel label="Loading supplier profile…" lines={10} />}
          {detail.isError && <FormAlert error={toApiError(detail.error)} onRetry={() => void detail.refetch()} />}
          {detail.data && <SupplierReview key={detail.data.id} data={detail.data} busy={decision.isPending} onAct={act} />}
        </>
      ) : (
        <>
          {!directory && <AutomaticPublication />}
          <StatusChips label="Publication status" value={status} options={directory ? ALL_FIRST : STATUSES} onChange={(value) => filter({ status: value })} />
          <FilterBar>
            <FilterField label="Search by business name">
              <QueueSearch value={q} onSearch={(text) => filter({ q: text })} />
            </FilterField>
            {directory && ([
              ['category', 'Category', categories.data?.map((one) => [one.slug, one.name])],
              ['location', 'Base town', locations.data?.filter((one) => one.type !== 'province').map((one) => [one.slug, one.name])],
              ['plan', 'Plan', query.data?.plans?.map((one) => [one.code, one.name])],
              ['verification', 'Verification', VERIFICATION.map((one) => [one, humanize(one)])],
            ] as [keyof SupplierFilters, string, [string, string][] | undefined][]).map(([key, label, options]) => (
              <FilterField key={key} label={label}>
                <select value={narrowed[key] ?? ''} onChange={(event) => filter({ [key]: event.target.value })} className={controlClass}>
                  <option value="">All</option>
                  {options?.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
              </FilterField>
            ))}
          </FilterBar>
          {isFirstLoad(query) && <SkeletonTable label="Loading suppliers…" columns={COLUMNS} />}
          {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
          {!query.isPlaceholderData && query.data?.data.length === 0 && <EmptyState action={isNarrowed ? <Button variant="outline" className="h-11" onClick={() => filter({ q: '', category: '', location: '', plan: '', verification: '' })}>{directory ? 'Clear filters' : 'Clear the search'}</Button> : undefined}>{directory && isNarrowed ? 'No suppliers match these filters.' : q ? (status === 'all' ? 'No suppliers match that name.' : 'No suppliers with this status match that name. Choose All to search every status.') : status === 'pending_review' ? 'No suppliers are waiting for review.' : 'No suppliers with this status.'}</EmptyState>}
          {query.data && query.data.data.length > 0 && (
            <Updating busy={query.isPlaceholderData}>
              <DataTable caption="Suppliers" columns={COLUMNS}>
                {query.data.data.map((item) => (
                  <Row key={item.id}>
                    <RowHeader>{item.name}<span className="block text-xs font-normal text-muted-foreground">{item.slug}</span>
                      {status === 'all' && <StatusPill status={item.status} />}
                      {item.missing_for_visibility.length > 0 && <span className="block text-xs font-normal text-warning">Published, not visible: needs {item.missing_for_visibility.join(', ')}</span>}
                    </RowHeader>
                    <Cell label="Category"><span className="max-md:text-right">{item.categories.join(', ') || 'None'}</span></Cell>
                    <Cell label="Base town">{item.base_location ?? 'None'}</Cell>
                    <Cell label="Profile" align="right">{item.completeness_score}%</Cell>
                    <Cell label="Verification"><StatusPill status={item.verification_status} /></Cell>
                    <Cell label="Submitted" className="text-muted-foreground md:whitespace-nowrap">{formatDate(item.submitted_at)}</Cell>
                    <ActionsCell><Button size="sm" variant="outline" className={rowButtonClass} aria-describedby={`supplier-${item.id}`} onClick={() => change({ open: item.id })}>Inspect profile</Button><span id={`supplier-${item.id}`} hidden>{item.name}</span></ActionsCell>
                  </Row>
                ))}
              </DataTable>
            </Updating>
          )}
          {query.data && <Pagination meta={query.data.meta} page={page} noun={['supplier', 'suppliers']} onPage={(next) => change({ page: String(next) })} />}
        </>
      )}
      <ReasonDialog
        open={pending !== null}
        title={pending ? `${ACTION[pending.action].label}: ${pending.name}` : ''}
        description={pending ? ACTION[pending.action].text : ''}
        label={pending?.action === 'publish' ? 'Note (optional)' : 'Reason'}
        required={pending?.action !== 'publish'}
        confirmLabel={pending ? ACTION[pending.action].label : ''}
        destructive={!!pending && ['reject', 'suspend'].includes(pending.action)}
        pending={decision.isPending}
        error={decision.isError ? withFieldMessage(decision.error) : null}
        onConfirm={(reason) => pending && decision.mutate({ ...pending, reason: reason || undefined })}
        onClose={() => setPending(null)}
      />
    </AdminPage>
  )
}

export default AdminPublicationQueuePage
