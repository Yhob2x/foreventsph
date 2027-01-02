import { Link } from '@inertiajs/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AdminPage } from '@/components/admin/admin-page'
import { ratioDetail, ReportSection, ReportTable } from '@/components/admin/report'
import { NOT_ENOUGH, StatTile } from '@/components/admin/stat-tile'
import { StatusChips } from '@/components/admin/status-chips'
import { ReportTabs } from '@/components/admin/report-tabs'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonStats, SkeletonText, Updating } from '@/components/skeletons'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDate, percent } from '@/lib/admin/format'
import { getSearchInsights, searchInsightsKey, type SearchInsights, type SearchInsightsDays } from '@/lib/admin/search-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'

const COUNTS = ['Searches', 'Led to a profile', 'Led to an inquiry', 'Last 7 days', '7 days before']
const rowLink = 'inline-flex min-h-11 items-center font-semibold text-brand-strong underline underline-offset-4 md:min-h-0'

function Report({ data }: { data: SearchInsights }) {
  const ms = (value: number | null) => value === null ? null : `${value.toLocaleString('en-PH')} ms`
  return (
    <>
      <ReportSection id="quality-heading" title="Search quality">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Searches" value={data.searches} detail="First page of a search or filter" />
          <StatTile label="With results" value={data.with_results} />
          <StatTile label="Without results" value={percent(data.zero_result_rate.value)} detail={ratioDetail(data.zero_result_rate)} />
          <StatTile label="Spelling corrected" value={percent(data.corrected_rate.value)} detail={ratioDetail(data.corrected_rate)} />
          <StatTile label="Led to a profile visit" value={percent(data.click_rate.value)} detail={ratioDetail(data.click_rate)} />
          <StatTile label="Led to an inquiry" value={percent(data.inquiry_rate.value)} detail={ratioDetail(data.inquiry_rate)} />
          <StatTile label="Average time" value={ms(data.speed.average_ms)} detail="To find and count the results" />
          <StatTile label="Slowest 5%" value={ms(data.speed.p95_ms)} detail="Take at least this long" />
        </dl>
        <p className="text-sm text-muted-foreground">A visit or an inquiry counts for a search when it follows from its results in the same tab within 24 hours. Searches are stored without the person, and deleted after 90 days.</p>
      </ReportSection>

      <ReportSection id="missed-heading" title="What customers do not find">
        <div className="grid gap-3 lg:grid-cols-2">
          <ReportTable counts={COUNTS} caption="Searches without results" head={['Typed', 'Searches', 'Teach']} empty="None in this period."
            rows={data.zero_result_terms.map((row) => [row.label, row.searches, <Link key="add" href={`/admin/search-words?add=${encodeURIComponent(row.label)}`} aria-label={`Add word “${row.label}” to the search words`} className={rowLink}>Add word</Link>])} />
          <ReportTable counts={COUNTS} caption="Corrected spellings" head={['Typed', 'Read as', 'Searches']} empty="None in this period."
            rows={data.corrections.map((row) => [row.label, row.corrected, row.searches])} />
        </div>
      </ReportSection>

      <ReportSection id="wanted-heading" title="What customers look for">
        <ReportTable counts={COUNTS} caption="Popular searches" head={['Search', 'Searches', 'Led to a profile', 'Led to an inquiry']}
          rows={data.popular_terms.map((row) => [row.label, row.searches, row.clicked, row.inquired])} />
        <div className="grid gap-3 lg:grid-cols-2">
          <ReportTable counts={COUNTS} caption="Rising searches" head={['Search', 'Last 7 days', '7 days before']} empty="Nothing was searched more than the week before, at least 3 times."
            rows={data.trending_terms.map((row) => [row.label, row.searches, row.before])} />
          <ReportTable counts={COUNTS} caption="Categories" head={['Category', 'Searches']} rows={data.categories.map((row) => [row.label, row.searches])} />
          <ReportTable counts={COUNTS} caption="Locations" head={['Location', 'Searches']} rows={data.locations.map((row) => [row.label, row.searches])} />
        </div>
      </ReportSection>
    </>
  )
}

/** Search report (WP-9.8): recorded searches only (BR-278). */
export function AdminSearchPage() {
  usePageTitle('Search report')
  const { params, change } = useListParams()
  const chosen = Number(params.get('days'))
  const days: SearchInsightsDays = chosen === 7 || chosen === 90 ? chosen : 30
  const query = useQuery({ queryKey: [...searchInsightsKey, days], queryFn: () => getSearchInsights(days), placeholderData: keepPreviousData })

  return (
    <AdminPage title="Search report" intro={<>What customers search for, what they do not find, and what a search leads to. A figure with nothing to count shows “{NOT_ENOUGH}”.</>}>
      <ReportTabs />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <StatusChips label="Period" value={String(days)} options={[['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']]} onChange={(value) => change({ days: value === '30' ? '' : value }, { replace: true })} />
        {/* The line keeps its height while the dates load. */}
        <p className="min-h-5 text-sm text-muted-foreground">{query.data && `${formatDate(query.data.from)} to ${formatDate(query.data.to)}`}</p>
      </div>
      {query.isPending && <Loading label="Loading the report…" className="grid gap-6"><SkeletonStats count={8} /><SkeletonText lines={4} /></Loading>}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && <Updating busy={query.isPlaceholderData} className="grid gap-6"><Report data={query.data} /></Updating>}
    </AdminPage>
  )
}

export default AdminSearchPage
