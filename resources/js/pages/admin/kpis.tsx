import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { AdminPage, FilterBar, FilterField } from '@/components/admin/admin-page'
import { controlClass } from '@/components/admin/control-class'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonStats, SkeletonText, Updating } from '@/components/skeletons'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { formatDate } from '@/lib/admin/format'
import { adminKpisKey, getKpis, type AdminKpis } from '@/lib/admin/kpis-api'
import { cn } from '@/lib/utils'

const NOT_ENOUGH = 'Not enough data'
/** Table columns that hold counts, right-aligned like their cells. */
const NUMBER_COLUMNS = new Set(['Suppliers', 'Inquiries', 'Event requests', 'Searches', 'Profile views'])
const number = (value: number) => value.toLocaleString('en-PH')
const percent = (ratio: { value: number | null; numerator: number; denominator: number }) =>
  ratio.value === null ? NOT_ENOUGH : `${Math.round(ratio.value * 1000) / 10}%`
const of = (ratio: { numerator: number; denominator: number }) => ratio.denominator > 0 ? `${number(ratio.numerator)} of ${number(ratio.denominator)}` : undefined

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={value === NOT_ENOUGH ? 'mt-1 text-base text-muted-foreground' : 'mt-1 text-2xl font-semibold tabular-nums'}>{value}</dd>
      {detail && <dd className="mt-1 text-sm text-muted-foreground">{detail}</dd>}
    </div>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid min-w-0 gap-4 border-t border-border pt-6">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** A small table, or "Not enough data" when it has no rows. */
function Table({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="h-fit min-w-0 overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <caption className="px-4 py-3 text-left font-medium">{caption}</caption>
        <thead className="bg-muted text-left"><tr>{head.map((cell) => <th key={cell} scope="col" className={cn('px-4 py-2 font-medium', NUMBER_COLUMNS.has(cell) && 'text-right')}>{cell}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border hover:bg-accent/50">
              {row.map((cell, j) => <td key={j} className={typeof cell === 'number' ? 'px-4 py-2 text-right tabular-nums' : 'px-4 py-2'}>{typeof cell === 'number' ? number(cell) : cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">{NOT_ENOUGH}</p>}
    </div>
  )
}

function Report({ data }: { data: AdminKpis }) {
  const { supply, demand, discovery } = data
  const median = (value: number | null, unit: string) => value === null ? NOT_ENOUGH : `${number(value)} ${unit}`

  return (
    <>
      <Section id="supply-heading" title="Supply">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Published suppliers" value={number(supply.published)} detail="Now" />
          <Tile label="Verified share" value={percent(supply.verified_share)} detail={of(supply.verified_share)} />
          <Tile label="Median profile completeness" value={supply.median_completeness.value === null ? NOT_ENOUGH : `${supply.median_completeness.value}%`} />
          <Tile label="Median registration → publication" value={median(supply.median_days_to_publication.value, 'days')} detail={supply.median_days_to_publication.sample > 0 ? `${supply.median_days_to_publication.sample} published in this period` : undefined} />
        </dl>
        <Table caption="Published suppliers per category and base town" head={['Category', 'Town', 'Suppliers']}
          rows={supply.by_category_area.map((row) => [row.category, row.area ?? '—', row.suppliers])} />
      </Section>

      <Section id="demand-heading" title="Demand and lead quality">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Inquiries" value={number(demand.inquiries)} detail="Spam excluded" />
          <Tile label="Event requests" value={number(demand.event_requests)} />
          <Tile label="Matched suppliers per request" value={demand.matched_suppliers_per_request.value === null ? NOT_ENOUGH : String(demand.matched_suppliers_per_request.value)}
            detail={demand.matched_suppliers_per_request.requests > 0 ? `Across ${number(demand.matched_suppliers_per_request.requests)} matched requests` : undefined} />
          <Tile label="Supplier response rate" value={demand.response_rate.value === null ? NOT_ENOUGH : percent(demand.response_rate)}
            detail={demand.response_rate.value === null ? `Shown from ${demand.response_rate.min_sample} inquiries and leads, guests left out; ${number(demand.response_rate.denominator)} so far` : of(demand.response_rate)} />
          <Tile label="Median first response" value={median(demand.median_first_response_hours.value, 'hours')}
            detail={demand.median_first_response_hours.sample > 0 ? `${number(demand.median_first_response_hours.sample)} responses` : undefined} />
          <Tile label="Proposal acceptance" value={percent(demand.proposal_acceptance)} detail={of(demand.proposal_acceptance)} />
          <Tile label="Self-reported bookings" value={number(demand.self_reported_bookings)} detail="Reported by suppliers, not confirmed" />
          <Tile label="Spam or invalid" value={percent(demand.spam_rate)} detail={of(demand.spam_rate)} />
          <Tile label="Profile view → inquiry" value={percent(demand.profile_to_inquiry)} detail={of(demand.profile_to_inquiry)} />
        </dl>
        <Table caption="Per month" head={['Month', 'Inquiries', 'Event requests']}
          rows={demand.by_month.map((row) => [row.month, row.inquiries, row.event_requests])} />
      </Section>

      <Section id="discovery-heading" title="Discovery">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Searches" value={number(discovery.searches)} detail="First page of a search or filter" />
          <Tile label="Searches with no results" value={number(discovery.zero_result_searches)} />
          <Tile label="Visits from shared links" value={number(discovery.share_visits)} detail="Opened through a supplier's or admin's shared link; one per visitor a day" />
        </dl>
        <p className="text-sm text-muted-foreground">Search → profile click-through is not measured: searches are stored without any visitor link.</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <Table caption="Top search terms" head={['Term', 'Searches']} rows={discovery.top_terms.map((row) => [row.label, row.searches])} />
          <Table caption="Top categories" head={['Category', 'Searches']} rows={discovery.top_categories.map((row) => [row.label, row.searches])} />
          <Table caption="Top locations" head={['Location', 'Searches']} rows={discovery.top_locations.map((row) => [row.label, row.searches])} />
          <Table caption="Most viewed suppliers" head={['Supplier', 'Profile views']}
            rows={discovery.most_viewed_suppliers.map((row) => [row.name, row.views])} />
        </div>
      </Section>
    </>
  )
}

/** KPI report (WP-3.5, MASTER_BLUEPRINT §20): real recorded data only (BR-278). */
export function AdminKpisPage() {
  usePageTitle('KPI report')
  const [days, setDays] = useState<30 | 90>(30)
  const query = useQuery({ queryKey: [...adminKpisKey, days], queryFn: () => getKpis(days), placeholderData: keepPreviousData })

  return (
    <AdminPage title="KPI report" intro={<>Recorded data only: no targets, benchmarks or projections. A figure with nothing to count shows “{NOT_ENOUGH}”.</>}>
      <FilterBar>
        <FilterField label="Period">
          <select value={days} onChange={(event) => setDays(Number(event.target.value) === 90 ? 90 : 30)} className={controlClass}>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        </FilterField>
        {query.data && <p className="text-sm text-muted-foreground sm:flex sm:h-11 sm:items-center">{formatDate(query.data.from)} to {formatDate(query.data.to)}</p>}
      </FilterBar>
      {query.isPending && (
        <Loading label="Loading the report…" className="grid gap-6">
          {[4, 8].map((count) => (
            <div key={count} className="grid gap-4 border-t border-border pt-6">
              <div className="skeleton h-7 w-48 rounded" />
              <SkeletonStats count={count} />
              <SkeletonText lines={4} className="gap-3 rounded-lg border border-border p-4" />
            </div>
          ))}
        </Loading>
      )}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && <Updating busy={query.isPlaceholderData} className="grid gap-6"><Report data={query.data} /></Updating>}
    </AdminPage>
  )
}

export default AdminKpisPage
