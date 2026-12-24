import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon } from 'dafyn'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonForm, SkeletonStats, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import {
  eventPlanReportCsvUrl, eventPlanReportKey, getEventPlanReport, getPlannerWeights, plannerWeightsKey, savePlannerWeights,
  type EventPlanReport, type EventPlanReportFilters, type PlannerWeights,
} from '@/lib/admin/event-plans-api'
import { formatDate } from '@/lib/admin/format'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

const NOT_ENOUGH = 'Not enough data yet'
const WEIGHTS: { key: keyof PlannerWeights; label: string; hint: string }[] = [
  { key: 'category', label: 'Service', hint: 'The service is the supplier’s main one' },
  { key: 'location', label: 'Location', hint: 'Based in the event’s town, or serves it' },
  { key: 'quality', label: 'Profile', hint: 'Complete profile, verified, recognized' },
  { key: 'portfolio', label: 'Work', hint: 'Shows or takes this event type' },
  { key: 'response', label: 'Answers', hint: 'How often inquiries get an answer' },
  { key: 'preferences', label: 'Preferences', hint: 'Saved by the planner, or fits the planned amount' },
]

function Tile({ label, value, detail }: { label: string; value: number | string | null; detail?: string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={value === null ? 'mt-1 text-base text-muted-foreground' : 'mt-1 text-2xl font-semibold tabular-nums'}>{value === null ? NOT_ENOUGH : typeof value === 'number' ? value.toLocaleString('en-PH') : value}</dd>
      {detail && <dd className="mt-1 text-sm text-muted-foreground">{detail}</dd>}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-4 border-t border-border pt-6">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

const tiles = 'grid grid-cols-2 gap-3 lg:grid-cols-4'
const percent = (rate: number | null) => rate === null ? null : `${Math.round(rate * 1000) / 10}%`

function Report({ data }: { data: EventPlanReport }) {
  return (
    <>
      <Section title="Planning">
        <dl className={tiles}>
          <Tile label="Plans created" value={data.plans_created} detail="Copies included" />
          <Tile label="Made from a shared plan" value={data.plans_copied} />
          <Tile label="Worked on after creation" value={percent(data.activation_rate)} detail="Share of the plans created" />
          <Tile label="People planning" value={data.active_planners} detail="Changed at least one plan" />
          <Tile label="Tasks completed" value={data.tasks_completed} />
          <Tile label="Suppliers added" value={data.suppliers_added} detail="Copied ones left out" />
          <Tile label="Inquiries from plans" value={data.inquiries} detail="Spam excluded" />
          <Tile label="Plans with an inquiry" value={percent(data.inquiry_rate)} detail="Share of the plans created" />
        </dl>
      </Section>
      <Section title="Shared plans">
        <dl className={tiles}>
          <Tile label="Plans shared" value={data.plans_published} />
          <Tile label="Waiting for review" value={data.waiting_for_review} detail="Now" />
          <Tile label="Views" value={data.plan_views} detail="One per visitor, plan and day" />
          <Tile label="Copies made" value={data.copies_of_published} />
          <Tile label="Copies per view" value={percent(data.copy_rate)} />
        </dl>
      </Section>
    </>
  )
}

function WeightsForm({ saved }: { saved: PlannerWeights }) {
  const client = useQueryClient()
  const id = useId()
  const [values, setValues] = useState(() => Object.fromEntries(WEIGHTS.map(({ key }) => [key, String(saved[key])])) as Record<keyof PlannerWeights, string>)
  const save = useMutation({
    mutationFn: savePlannerWeights,
    onSuccess: (weights) => client.setQueryData(plannerWeightsKey, weights),
  })
  const total = WEIGHTS.reduce((sum, { key }) => sum + Number(values[key]), 0)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (total === 100 && !save.isPending) save.mutate(Object.fromEntries(WEIGHTS.map(({ key }) => [key, Number(values[key])])) as PlannerWeights)
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {WEIGHTS.map(({ key, label, hint }) => (
          <div key={key} className="grid content-start gap-1.5 text-sm">
            <label htmlFor={`${id}-${key}`} className="font-medium">{label}</label>
            <input id={`${id}-${key}`} type="number" inputMode="numeric" min="0" max="100" step="1" required value={values[key]} aria-describedby={`${id}-${key}-hint`}
              onChange={(event) => { save.reset(); setValues({ ...values, [key]: event.target.value }) }} className={controlClass} />
            <p id={`${id}-${key}-hint`} className="text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
      {save.isError && <FormAlert error={withFieldMessage(save.error)} />}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" className="h-11 px-6" disabled={total !== 100 || save.isPending}>{save.isPending ? 'Saving…' : 'Save points'}</Button>
        <p role="status" className={total === 100 ? 'text-sm text-muted-foreground' : 'text-sm font-medium text-destructive'}>{save.isSuccess ? 'Points saved.' : `Total ${total} of 100.${total === 100 ? '' : ' The points must add up to 100.'}`}</p>
      </div>
    </form>
  )
}

function Weights() {
  const query = useQuery({ queryKey: plannerWeightsKey, queryFn: getPlannerWeights })
  return (
    <Section title="Supplier suggestions in plans">
      <p className="max-w-prose text-sm text-muted-foreground">How many points out of 100 each part counts for when the planner suggests suppliers. Paid places are never part of the points: they show apart, with a label. Search and rankings do not use these points.</p>
      {query.isPending && <SkeletonForm label="Loading the points…" />}
      {query.isError && !query.data && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && <WeightsForm saved={query.data} />}
    </Section>
  )
}

/** Event planner numbers (WP-6.1): recorded data only, with a CSV for Power BI or a spreadsheet. */
export function AdminEventPlanAnalyticsPage() {
  usePageTitle('Event planner report')
  const { data: me } = useMe()
  const [filters, setFilters] = useState<EventPlanReportFilters>({})
  const query = useQuery({ queryKey: [...eventPlanReportKey, filters], queryFn: () => getEventPlanReport(filters), placeholderData: keepPreviousData })
  const events = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations })
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories })
  const set = (key: keyof EventPlanReportFilters, value: string) => {
    const next = { ...filters, [key]: value }
    if (!value) delete next[key]
    setFilters(next)
  }
  const menu = (label: string, key: keyof EventPlanReportFilters, all: string, options: { slug: string; name: string }[] = []) => (
    <FilterField label={label}>
      <select value={filters[key] ?? ''} onChange={(event) => set(key, event.target.value)} className={controlClass}>
        <option value="">{all}</option>
        {options.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
      </select>
    </FilterField>
  )

  return (
    <AdminPage title="Event planner report" intro="Recorded data only: no estimates or targets. The filters pick plans; every number is about those plans in the period."
      actions={me?.permissions.includes('data.export') && (
        <Button asChild variant="outline" className="h-11"><a href={eventPlanReportCsvUrl(filters)} download><DownloadIcon aria-hidden="true" />Download CSV</a></Button>
      )}>
      <FilterBar className="grid-cols-2">
        <FilterField label="From"><input type="date" max={filters.to} value={filters.from ?? ''} onChange={(event) => set('from', event.target.value)} className={controlClass} /></FilterField>
        <FilterField label="To"><input type="date" min={filters.from} value={filters.to ?? ''} onChange={(event) => set('to', event.target.value)} className={controlClass} /></FilterField>
        {menu('Event type', 'event_type', 'All event types', events.data)}
        {menu('Town', 'location', 'All of Negros', locations.data)}
        {menu('Supplier category', 'category', 'All categories', categories.data)}
        {menu('Sharing', 'publication', 'All plans', [{ slug: 'private', name: 'Not shared' }, { slug: 'unlisted', name: 'Unlisted' }, { slug: 'public', name: 'Public' }, { slug: 'hidden', name: 'Hidden' }])}
      </FilterBar>
      {query.data && !query.isError && <p className="text-sm text-muted-foreground">{formatDate(query.data.from)} to {formatDate(query.data.to)}{!filters.from && !filters.to && ', the last 30 days'}</p>}
      {query.isPending && (
        <Loading label="Loading the report…" className="grid gap-6">
          {[8, 5].map((count) => <div key={count} className="grid gap-4 border-t border-border pt-6"><div className="skeleton h-7 w-48 rounded" /><SkeletonStats count={count} /></div>)}
        </Loading>
      )}
      {query.isError && <FormAlert error={withFieldMessage(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && !query.isError && <Updating busy={query.isPlaceholderData} className="grid gap-6"><Report data={query.data} /></Updating>}
      {me?.permissions.includes('settings.manage') && <Weights />}
    </AdminPage>
  )
}

export default AdminEventPlanAnalyticsPage
