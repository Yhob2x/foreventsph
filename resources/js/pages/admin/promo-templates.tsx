import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { PlusIcon } from 'dafyn'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { controlClass, rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader } from '@/components/admin/data-table'
import { EmptyState } from '@/components/admin/list-states'
import { SkeletonTable } from '@/components/skeletons'
import { QueueSearch } from '@/components/admin/queue-search'
import { PromoCollectionsDialog } from '@/components/admin/promo-collections-dialog'
import { PromoTemplateDialog } from '@/components/admin/promo-template-dialog'
import { StatusPill } from '@/components/admin/status-badge'
import { FormAlert } from '@/components/auth/form-alert'
import { FadeImage } from '@/components/public/fade-image'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { formatDate } from '@/lib/admin/format'
import { adminPromoKey, getPromoOptions, listPromoTemplates, promoTemplateAction, type AdminPromoTemplate, type PromoUsage, type UsagePeriod } from '@/lib/admin/promo-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toast } from '@/lib/toast'

const COLUMNS = [{ label: 'Template' }, { label: 'Status' }, { label: 'Season' }, { label: 'Categories' }, { label: 'Use' }, { label: 'Actions', srOnly: true }]
const NO_FILTERS = { q: '', tier: '', status: '', category: '', collection: '' }
/** 40 designs as cards made the phone page 16,000 px tall. Search and filters still cover all of them. */
const FIRST_TEMPLATES = 20
const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' })
const USES: [keyof PromoUsage, one: string, many: string][] = [
  ['view', 'view', 'views'], ['select', 'selection', 'selections'], ['create', 'design made', 'designs made'], ['export', 'download', 'downloads'],
  ['upgrade', 'upgrade click', 'upgrade clicks'], ['businesses', 'business', 'businesses'],
]

function season({ available_from: from, available_until: until, repeats_yearly }: AdminPromoTemplate) {
  if (!from && !until) return 'All year'
  if (repeats_yearly && from && until) return `${DAY.format(new Date(`${from}T00:00:00+08:00`))} to ${DAY.format(new Date(`${until}T00:00:00+08:00`))}, every year`
  if (from && until) return `${formatDate(from)} to ${formatDate(until)}`
  return from ? `From ${formatDate(from)}` : `Until ${formatDate(until)}`
}

function Usage({ usage }: { usage?: PromoUsage }) {
  const used = USES.filter(([key]) => usage?.[key])
  if (!usage || used.length === 0) return <span className="text-muted-foreground">No use yet</span>
  return (
    <ul className="tabular-nums max-md:text-right">
      {used.map(([key, one, many]) => <li key={key}>{usage[key].toLocaleString('en-PH')} {usage[key] === 1 ? one : many}</li>)}
    </ul>
  )
}

/** Admin Template Manager of the Promo Studio (WP-2.15). */
export function AdminPromoTemplatesPage() {
  usePageTitle('Promo templates')
  const client = useQueryClient()
  const { params, filter } = useListParams()
  const filters = Object.fromEntries(Object.keys(NO_FILTERS).map((key) => [key, params.get(key) ?? ''])) as typeof NO_FILTERS
  const period: UsagePeriod = params.get('period') === '90' ? '90' : params.get('period') === 'all' ? 'all' : '30'
  const [showAll, setShowAll] = useState(false)
  const [editing, setEditing] = useState<AdminPromoTemplate | 'new' | null>(null)
  const [unpublishing, setUnpublishing] = useState<AdminPromoTemplate | null>(null)
  const [managingCollections, setManagingCollections] = useState(false)
  const options = useQuery({ queryKey: [...adminPromoKey, 'options'], queryFn: getPromoOptions })
  const templates = useQuery({ queryKey: [...adminPromoKey, 'templates', period], queryFn: () => listPromoTemplates(period), placeholderData: keepPreviousData })
  const refresh = () => {
    for (const part of ['templates', 'options']) void client.invalidateQueries({ queryKey: [...adminPromoKey, part] })
  }
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'publish' | 'unpublish' | 'duplicate' }) => promoTemplateAction(id, action),
    onSuccess: (template, { action }) => {
      refresh()
      if (action === 'duplicate') setEditing(template)
      toast(action === 'duplicate' ? `${template.name} is saved as a draft.`
        : action === 'unpublish' ? `${template.name} is a draft again.`
          : template.live ? `${template.name} is published.` : `${template.name} is published. Suppliers see it when its season starts.`)
    },
  })

  const data = options.data
  const categoryName = new Map(data?.categories.map(({ slug, name }) => [slug, name]))
  const collectionName = new Map(data?.collections.map(({ id, name }) => [id, name]))
  const search = filters.q.trim().toLowerCase()
  const shown = templates.data?.filter((item) =>
    (!filters.tier || item.tier === filters.tier)
    && (!filters.status || item.status === filters.status)
    // A template without categories suits every one.
    && (!filters.category || item.categories.length === 0 || item.categories.includes(filters.category))
    && (!filters.collection || item.collection === filters.collection)
    && (!search || `${item.name} ${item.description}`.toLowerCase().includes(search)))
  const failed = templates.isError ? templates : options.isError ? options : null

  return (
    <AdminPage
      title="Promo templates"
      intro="Designs suppliers can use in Promo Studio."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="lg" disabled={!data} onClick={() => setManagingCollections(true)}>Collections</Button>
          <Button size="lg" disabled={!data} onClick={() => setEditing('new')}><PlusIcon aria-hidden="true" /> New template</Button>
        </div>
      }
    >
      <FilterBar className="grid-cols-2">
        <FilterField label="Search"><QueueSearch value={filters.q} onSearch={(text) => filter({ q: text })} /></FilterField>
        <FilterField label="Access">
          <select value={filters.tier} onChange={(event) => filter({ tier: event.target.value })} className={controlClass}>
            <option value="">All</option>
            <option value="free">Free</option>
            <option value="premium">Premium</option>
          </select>
        </FilterField>
        <FilterField label="Status">
          <select value={filters.status} onChange={(event) => filter({ status: event.target.value })} className={controlClass}>
            <option value="">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </FilterField>
        <FilterField label="Category">
          <select value={filters.category} onChange={(event) => filter({ category: event.target.value })} className={controlClass}>
            <option value="">{options.isPending ? 'Loading…' : 'All categories'}</option>
            {data?.categories.map(({ slug, name }) => <option key={slug} value={slug}>{name}</option>)}
          </select>
        </FilterField>
        <FilterField label="Collection">
          <select value={filters.collection} onChange={(event) => filter({ collection: event.target.value })} className={controlClass}>
            <option value="">{options.isPending ? 'Loading…' : 'All collections'}</option>
            {data?.collections.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </FilterField>
        <FilterField label="Use in">
          <select value={period} onChange={(event) => filter({ period: event.target.value === '30' ? '' : event.target.value })} className={controlClass}>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All time</option>
          </select>
        </FilterField>
      </FilterBar>
      {act.isError && <FormAlert error={toApiError(act.error)} />}
      {failed && <FormAlert error={toApiError(failed.error)} onRetry={() => void failed.refetch()} />}
      {templates.isPending && <SkeletonTable label="Loading templates…" columns={COLUMNS} rows={4} thumb />}
      {shown?.length === 0 && (
        templates.data?.length
          ? <EmptyState action={<Button variant="outline" className="h-11" onClick={() => filter(NO_FILTERS)}>Clear filters</Button>}>No templates match these filters.</EmptyState>
          : <EmptyState>No templates yet.</EmptyState>
      )}
      {shown && shown.length > 0 && (
        <DataTable caption="Promo templates" columns={COLUMNS}>
          {(showAll ? shown : shown.slice(0, FIRST_TEMPLATES)).map((item) => (
            <Row key={item.id}>
              <RowHeader>
                <div className="flex items-center gap-3">
                  <FadeImage key={item.preview_url} src={item.preview_url} alt="" loading="lazy" decoding="async" className="size-20 shrink-0 rounded border border-border bg-muted object-contain" failedClassName="aspect-auto" />
                  <div className="min-w-0">
                    <span className="break-words">{item.name}</span>
                    {item.collection && <span className="block text-sm font-normal text-muted-foreground">{collectionName.get(item.collection)}</span>}
                  </div>
                </div>
              </RowHeader>
              <Cell label="Status">
                <div className="flex flex-wrap gap-1.5 max-md:justify-end">
                  <StatusPill status={item.status} />
                  {item.status === 'published' && !item.live && <StatusPill status="pending" label="Out of season" />}
                  <StatusPill status={item.tier === 'premium' ? 'open' : 'free'} label={item.tier === 'premium' ? 'Premium' : 'Free'} />
                </div>
              </Cell>
              <Cell label="Season">{season(item)}</Cell>
              <Cell label="Categories"><span className="break-words max-md:text-right">{item.categories.map((slug) => categoryName.get(slug) ?? slug).join(', ') || 'All'}</span></Cell>
              <Cell label="Use">
                <div className="md:min-w-32">
                  <Usage usage={item.usage} />
                  {item.designs_count > 0 && <p className="text-muted-foreground max-md:text-right">{item.designs_count.toLocaleString('en-PH')} saved now</p>}
                </div>
              </Cell>
              <ActionsCell>
                <Button size="sm" variant="outline" className={rowButtonClass} disabled={!data} aria-label={`Edit ${item.name}`} onClick={() => setEditing(item)}>Edit</Button>
                <Button
                  size="sm" variant="outline" className={rowButtonClass} disabled={act.isPending} aria-label={`${item.status === 'published' ? 'Unpublish' : 'Publish'} ${item.name}`}
                  onClick={() => (item.status === 'published' ? setUnpublishing(item) : act.mutate({ id: item.id, action: 'publish' }))}
                >
                  {item.status === 'published' ? 'Unpublish' : 'Publish'}
                </Button>
                <Button size="sm" variant="outline" className={rowButtonClass} disabled={act.isPending || !data} aria-label={`Duplicate ${item.name}`} onClick={() => act.mutate({ id: item.id, action: 'duplicate' })}>Duplicate</Button>
              </ActionsCell>
            </Row>
          ))}
        </DataTable>
      )}
      {shown && !showAll && shown.length > FIRST_TEMPLATES && (
        <Button variant="outline" className="h-11 justify-self-start" onClick={() => setShowAll(true)}>Show all {shown.length.toLocaleString('en-PH')} templates</Button>
      )}

      {editing && data && (
        <PromoTemplateDialog
          key={editing === 'new' ? 'new' : editing.id}
          template={editing === 'new' ? null : editing}
          options={data}
          onSaved={(saved) => {
            refresh()
            toast(editing === 'new' ? `${saved.name} is saved as a draft.` : `${saved.name} is saved.`)
            // A new draft stays open, so its pictures can be added.
            setEditing(editing === 'new' ? saved : null)
          }}
          onFilesChanged={(saved) => { refresh(); setEditing(saved) }}
          onClose={() => setEditing(null)}
        />
      )}
      {managingCollections && data && <PromoCollectionsDialog collections={data.collections} onChanged={refresh} onClose={() => setManagingCollections(false)} />}
      <ConfirmDialog
        open={!!unpublishing}
        title={`Unpublish ${unpublishing?.name ?? 'template'}?`}
        description="It leaves the template library. Designs suppliers already saved with it keep working."
        confirmLabel="Unpublish"
        onConfirm={() => { act.mutate({ id: unpublishing!.id, action: 'unpublish' }); setUnpublishing(null) }}
        onClose={() => setUnpublishing(null)}
      />
    </AdminPage>
  )
}

export default AdminPromoTemplatesPage
