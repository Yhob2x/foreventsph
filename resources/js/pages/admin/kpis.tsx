import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { AdminPage } from '@/components/admin/admin-page'
import { ratioDetail, ReportSection, ReportTable } from '@/components/admin/report'
import { NOT_ENOUGH, StatTile } from '@/components/admin/stat-tile'
import { StatusChips } from '@/components/admin/status-chips'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonStats, SkeletonText, Updating } from '@/components/skeletons'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { formatDate, percent } from '@/lib/admin/format'
import { adminKpisKey, getKpis, type AdminKpis } from '@/lib/admin/kpis-api'
import { useListParams } from '@/lib/admin/use-list-params'

const COUNTS = ['Suppliers', 'Inquiries', 'Event requests', 'Searches', 'Profile views']
const number = (value: number) => value.toLocaleString('en-PH')

function Report({ data }: { data: AdminKpis }) {
  const { supply, demand, discovery } = data
  const median = (value: number | null, unit: string) => value === null ? null : `${number(value)} ${unit}`

  return (
    <>
      <ReportSection id="supply-heading" title="Supply">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Published suppliers" value={supply.published} detail="Now" />
          <StatTile label="No Facebook Page link" value={supply.without_facebook_page.count} detail={`Of ${number(supply.without_facebook_page.not_submitted)} businesses not submitted, now`} />
          <StatTile label="Verified share" value={percent(supply.verified_share.value)} detail={ratioDetail(supply.verified_share)} />
          <StatTile label="Median profile completeness" value={supply.median_completeness.value === null ? null : `${supply.median_completeness.value}%`} />
          <StatTile label="Median registration → publication" value={median(supply.median_days_to_publication.value, 'days')} detail={supply.median_days_to_publication.sample > 0 ? `${supply.median_days_to_publication.sample} published in this period` : undefined} />
        </dl>
        <ReportTable counts={COUNTS} caption="Published suppliers per category and base town" head={['Category', 'Town', 'Suppliers']}
          rows={supply.by_category_area.map((row) => [row.category, row.area ?? '—', row.suppliers])} />
      </ReportSection>

      <ReportSection id="demand-heading" title="Demand and lead quality">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Inquiries" value={demand.inquiries} detail="Spam excluded" />
          <StatTile label="Event requests" value={demand.event_requests} />
          <StatTile label="Matched suppliers per request" value={demand.matched_suppliers_per_request.value}
            detail={demand.matched_suppliers_per_request.requests > 0 ? `Across ${number(demand.matched_suppliers_per_request.requests)} matched requests` : undefined} />
          <StatTile label="Supplier response rate" value={percent(demand.response_rate.value)}
            detail={demand.response_rate.value === null ? `Shown from ${demand.response_rate.min_sample} inquiries and leads, guests left out; ${number(demand.response_rate.denominator)} so far` : ratioDetail(demand.response_rate)} />
          <StatTile label="Median first response" value={median(demand.median_first_response_hours.value, 'hours')}
            detail={demand.median_first_response_hours.sample > 0 ? `${number(demand.median_first_response_hours.sample)} responses` : undefined} />
          <StatTile label="Proposal acceptance" value={percent(demand.proposal_acceptance.value)} detail={ratioDetail(demand.proposal_acceptance)} />
          <StatTile label="Self-reported bookings" value={demand.self_reported_bookings} detail="Reported by suppliers, not confirmed" />
          <StatTile label="Spam or invalid" value={percent(demand.spam_rate.value)} detail={ratioDetail(demand.spam_rate)} />
          <StatTile label="Profile view → inquiry" value={percent(demand.profile_to_inquiry.value)} detail={ratioDetail(demand.profile_to_inquiry)} />
        </dl>
        <ReportTable counts={COUNTS} caption="Per month" head={['Month', 'Inquiries', 'Event requests']}
          rows={demand.by_month.map((row) => [row.month, row.inquiries, row.event_requests])} />
      </ReportSection>

      <ReportSection id="discovery-heading" title="Discovery">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Searches" value={discovery.searches} detail="First page of a search or filter" />
          <StatTile label="Searches with no results" value={discovery.zero_result_searches} />
          <StatTile label="Visits from shared links" value={discovery.share_visits} detail="Opened through a supplier's or admin's shared link; one per visitor a day" />
        </dl>
        <p className="text-sm text-muted-foreground">What a search leads to is in the <Link href="/admin/search" className="font-semibold text-brand-strong underline">Search report</Link>.</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <ReportTable counts={COUNTS} caption="Top search terms" head={['Term', 'Searches']} rows={discovery.top_terms.map((row) => [row.label, row.searches])} />
          <ReportTable counts={COUNTS} caption="Top categories" head={['Category', 'Searches']} rows={discovery.top_categories.map((row) => [row.label, row.searches])} />
          <ReportTable counts={COUNTS} caption="Top locations" head={['Location', 'Searches']} rows={discovery.top_locations.map((row) => [row.label, row.searches])} />
          <ReportTable counts={COUNTS} caption="Most viewed suppliers" head={['Supplier', 'Profile views']}
            rows={discovery.most_viewed_suppliers.map((row) => [row.name, row.views])} />
        </div>
      </ReportSection>
    </>
  )
}

/** KPI report (WP-3.5, MASTER_BLUEPRINT §20): real recorded data only (BR-278). */
export function AdminKpisPage() {
  usePageTitle('KPI report')
  const { params, change } = useListParams()
  const days = params.get('days') === '90' ? 90 : 30
  const query = useQuery({ queryKey: [...adminKpisKey, days], queryFn: () => getKpis(days), placeholderData: keepPreviousData })

  return (
    <AdminPage title="KPI report" intro={<>Recorded data only: no targets, benchmarks or projections. A figure with nothing to count shows “{NOT_ENOUGH}”.</>}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <StatusChips label="Period" value={String(days)} options={[['30', 'Last 30 days'], ['90', 'Last 90 days']]} onChange={(value) => change({ days: value === '90' ? value : '' }, { replace: true })} />
        {/* The line keeps its height while the dates load. */}
        <p className="min-h-5 text-sm text-muted-foreground">{query.data && `${formatDate(query.data.from)} to ${formatDate(query.data.to)}`}</p>
      </div>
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
