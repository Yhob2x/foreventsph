import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { PlusIcon } from 'dafyn'
import { AdminPage } from '@/components/admin/admin-page'
import { ContentTable } from '@/components/admin/content/content-table'
import { ContentTabs } from '@/components/admin/content/content-tabs'
import { EmptyState } from '@/components/admin/list-states'
import { StatTile } from '@/components/admin/stat-tile'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonDashboard } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { contentKey, contentPostUrl, getContentOverview } from '@/lib/admin/content-api'
import { formatDateTime } from '@/lib/admin/format'
import { toApiError } from '@/lib/api'

const QUICK = [
  ['Supplier ranking', 'type=top_suppliers'], ['Supplier spotlight', 'type=supplier_spotlight'], ['Marketplace statistics', 'type=marketplace_statistics'],
  ['Category highlight', 'type=category_highlight'], ['Event tips', 'type=planning_tips'],
] as const

/** Content Studio: social media posts made from recorded data (WP-9.19). */
export function AdminContentPage() {
  usePageTitle('Content Studio')
  const overview = useQuery({ queryKey: [...contentKey, 'overview'], queryFn: getContentOverview })
  const data = overview.data
  return (
    <AdminPage title="Content Studio" intro="Social media posts made from what is recorded on foreventsPh. You download them and post them yourself."
      actions={<Button asChild size="lg"><Link href="/admin/content/new"><PlusIcon aria-hidden="true" /> New post</Link></Button>}>
      <ContentTabs />
      {overview.isError && <FormAlert error={toApiError(overview.error)} onRetry={() => void overview.refetch()} />}
      {overview.isPending && <SkeletonDashboard label="Loading Content Studio…" />}
      {data && (
        <>
          {data.attention.length > 0 && (
            <section aria-labelledby="attention-heading" className="rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm">
              <h2 id="attention-heading" className="font-semibold">A business in these posts is not public any more, or took back its agreement</h2>
              <ul className="mt-1 grid">
                {data.attention.map((item) => <li key={item.id}><Link href={contentPostUrl(item.id)} className="inline-flex min-h-11 items-center text-brand-strong underline">{item.title}{item.status === 'published' && ' (published)'}</Link></li>)}
              </ul>
            </section>
          )}
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <StatTile label="All posts" value={data.counts.total} detail={data.counts.archived ? `${data.counts.archived} archived` : undefined} />
            <StatTile label="Drafts" value={data.counts.drafts} />
            <StatTile label="In review" value={data.counts.in_review} />
            <StatTile label="Ready to publish" value={data.counts.ready} />
            <StatTile label="Planned" value={data.counts.scheduled} />
            <StatTile label="Published" value={data.counts.published} />
          </dl>
          <p className="text-sm text-muted-foreground">
            {data.last_generated_at ? `Last post made ${formatDateTime(data.last_generated_at)}. ` : ''}
            {data.businesses.agreed} of {data.businesses.published} published {data.businesses.published === 1 ? 'business' : 'businesses'} agreed to be shown in posts.
          </p>
          <section aria-labelledby="quick-heading">
            <h2 id="quick-heading" className="mb-3 text-lg font-medium">Start with</h2>
            <div className="flex flex-wrap gap-2">
              {QUICK.map(([label, query]) => <Button key={query} asChild variant="outline" className="h-11"><Link href={`/admin/content/new?${query}`}>{label}</Link></Button>)}
              <Button asChild variant="outline" className="h-11"><Link href="/admin/content/templates">Browse templates</Link></Button>
            </div>
          </section>
          <section aria-labelledby="recent-heading">
            <h2 id="recent-heading" className="mb-3 text-lg font-medium">Recent posts</h2>
            {data.recent.length ? <ContentTable posts={data.recent} /> : <EmptyState action={<Button asChild variant="outline" className="h-11"><Link href="/admin/content/new">Make the first post</Link></Button>}>No posts yet.</EmptyState>}
          </section>
        </>
      )}
    </AdminPage>
  )
}

export default AdminContentPage
