import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { controlClass } from '@/components/admin/control-class'
import { QueueSearch } from '@/components/admin/queue-search'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonRows } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { contentKey, listContentSuppliers, type ContentCandidate, type ContentFilters, type ContentOptions, type ContentTypeOption } from '@/lib/admin/content-api'
import { toApiError } from '@/lib/api'
import { manilaToday } from '@/lib/supplier/promo-discount'

type Props = { type: ContentTypeOption; options: ContentOptions; filters: ContentFilters; onChange: (filters: ContentFilters) => void }

const PERIODS = [['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['month', 'This month'], ['custom', 'Choose dates']] as const
const field = 'grid min-w-0 gap-1.5 text-sm'

function Select({ label, value, onChange, empty, options }: { label: string; value?: string; onChange: (value: string) => void; empty?: string; options: readonly { key: string; label: string }[] }) {
  return (
    <label className={field}>
      <span className="font-medium">{label}</span>
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value)} className={controlClass}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
    </label>
  )
}

const where = (item: ContentCandidate) => [item.category, item.town].filter(Boolean).join(' · ')

/** One business that agreed to be shown, and for some posts one of its albums or services. */
function SupplierChoice({ type, filters, onChange }: Omit<Props, 'options'>) {
  const id = useId()
  const [text, setText] = useState('')
  const dates = type.filters.includes('period') ? { period: filters.period, from: filters.from, to: filters.to } : {}
  const ready = filters.period !== 'custom' || !!(filters.from && filters.to)
  const chosen = useQuery({
    queryKey: [...contentKey, 'suppliers', type.key, 'one', filters.supplier, dates], enabled: !!filters.supplier && ready,
    queryFn: () => listContentSuppliers({ type: type.key, id: filters.supplier, ...dates }),
  })
  const list = useQuery({
    queryKey: [...contentKey, 'suppliers', type.key, text, dates], enabled: !filters.supplier && ready,
    queryFn: () => listContentSuppliers({ type: type.key, q: text || undefined, ...dates }),
  })
  const choose = (supplier?: string) => onChange({ ...filters, supplier, album: undefined, service: undefined })

  if (filters.supplier) {
    const business = chosen.data?.[0]
    const parts = type.filters.includes('album') ? { label: 'Album', key: 'album' as const, items: business?.albums } : type.filters.includes('service') ? { label: 'Service', key: 'service' as const, items: business?.services } : null
    return (
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
          <div className="min-w-0">
            <p className="font-medium break-words">{business?.name ?? (chosen.isPending ? 'Loading…' : 'This business cannot be used any more')}</p>
            {business && <p className="text-muted-foreground">{where(business)}</p>}
          </div>
          <Button variant="outline" className="h-11" onClick={() => choose()}>Change business</Button>
        </div>
        {chosen.isError && <FormAlert error={toApiError(chosen.error)} onRetry={() => void chosen.refetch()} />}
        {parts && business && (parts.items?.length
          ? <Select label={parts.label} empty="Choose one" value={filters[parts.key]} onChange={(value) => onChange({ ...filters, [parts.key]: value || undefined })} options={parts.items.map((item) => ({ key: item.id, label: item.title }))} />
          : <p className="text-sm text-muted-foreground">This business has no public {parts.label.toLowerCase()} yet. Choose another one.</p>)}
      </div>
    )
  }

  return (
    <div className="grid gap-3">
      <div className={field}>
        <span id={id} className="font-medium">Business</span>
        <div role="group" aria-labelledby={id}><label><span className="sr-only">Search businesses</span><QueueSearch value={text} onSearch={setText} /></label></div>
        <p className="text-muted-foreground">Only published businesses whose owner agreed to be shown in foreventsPh posts.</p>
      </div>
      {list.isError && <FormAlert error={toApiError(list.error)} onRetry={() => void list.refetch()} />}
      {ready && list.isPending && <SkeletonRows label="Loading businesses…" />}
      {list.data?.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          {text ? 'No business with this name agreed to be shown.' : type.key === 'newly_verified' ? 'No business that agreed to be shown was verified in this period.' : 'No business agreed to be shown yet. Owners turn this on in their dashboard, under Recognition.'}
        </p>
      )}
      {!!list.data?.length && (
        <ul className="grid max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border">
          {list.data.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => choose(item.id)} className="grid min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                <span className="font-medium break-words">{item.name}</span>
                <span className="text-muted-foreground">{where(item)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Step 2: which recorded data the post shows. The server reads it; nothing here is a figure. */
export function FiltersForm({ type, options, filters, onChange }: Props) {
  const has = (name: string) => type.filters.includes(name)
  const set = (changes: ContentFilters) => onChange({ ...filters, ...changes })
  const metric = type.metrics.find(({ key }) => key === filters.metric) ?? type.metrics[0]
  const places = (list: { slug: string; name: string }[]) => list.map(({ slug, name }) => ({ key: slug, label: name }))
  if (type.filters.length === 0) return <p className="text-sm text-muted-foreground">This post uses written text only, so there is no data to choose.</p>

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {has('period') && <Select label="Period" value={filters.period ?? '30d'} onChange={(period) => set({ period, from: undefined, to: undefined })} options={PERIODS.map(([key, label]) => ({ key, label }))} />}
        {has('metric') && type.metrics.length > 1 && <Select label="Count by" value={metric?.key} onChange={(value) => set({ metric: value })} options={type.metrics} />}
        {has('period') && filters.period === 'custom' && (['from', 'to'] as const).map((key) => (
          <label key={key} className={field}>
            <span className="font-medium">{key === 'from' ? 'First day' : 'Last day'}</span>
            <input type="date" max={manilaToday()} value={filters[key] ?? ''} onChange={(event) => set({ [key]: event.target.value || undefined })} className={controlClass} />
          </label>
        ))}
        {has('location') && <Select label="Town" empty={type.key === 'location_highlight' ? 'Choose a town' : 'All towns'} value={filters.location} onChange={(value) => set({ location: value || undefined })} options={places(options.locations)} />}
        {has('category') && <Select label="Service" empty={type.key === 'category_highlight' ? 'Choose a service' : 'All services'} value={filters.category} onChange={(value) => set({ category: value || undefined })} options={places(options.supplier_categories)} />}
        {has('size') && (
          <Select label="Places on the list" value={String(filters.size ?? 5)} onChange={(value) => set({ size: Number(value) })}
            options={Array.from({ length: options.sizes.max - options.sizes.min + 1 }, (_, i) => ({ key: String(options.sizes.min + i), label: `Up to ${options.sizes.min + i}` }))} />
        )}
        {has('event') && <Select label="Event" empty="Any event" value={filters.event} onChange={(value) => set({ event: value || undefined })} options={places(options.event_types)} />}
        {has('milestone') && <Select label="Figure" empty="Choose a figure" value={filters.milestone} onChange={(value) => set({ milestone: value || undefined })} options={options.milestones} />}
      </div>
      {metric && <p className="max-w-prose text-sm text-muted-foreground"><span className="font-medium text-foreground">{metric.label}.</span> {metric.help}</p>}
      {has('supplier') && <SupplierChoice type={type} filters={filters} onChange={onChange} />}
    </div>
  )
}
