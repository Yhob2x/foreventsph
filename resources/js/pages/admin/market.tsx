import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { DownloadIcon } from 'dafyn'
import { AdminPage } from '@/components/admin/admin-page'
import { ReportSection, ReportTable } from '@/components/admin/report'
import { StatTile } from '@/components/admin/stat-tile'
import { StatusChips } from '@/components/admin/status-chips'
import { StatusPill } from '@/components/admin/status-badge'
import { ReportTabs } from '@/components/admin/report-tabs'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonStats, SkeletonText, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatDate, percent } from '@/lib/admin/format'
import { getMarketReport, marketCsvUrl, marketReportKey, type MarketReport, type MarketRow } from '@/lib/admin/market-api'
import { useListParams } from '@/lib/admin/use-list-params'
import { toApiError } from '@/lib/api'

const CHANGES: [keyof MarketReport['changes'], string][] = [
  ['searches', 'Searches'], ['profile_views', 'Profile views'], ['inquiries', 'Inquiries'],
  ['event_requests', 'Event requests'], ['offers_sent', 'Offers sent'], ['businesses_published', 'Businesses published'],
]
const JOURNEY: [keyof MarketReport['journey'], string][] = [
  ['made', 'Made'], ['reached_a_business', 'Reached a business'], ['got_an_offer', 'Got an offer'],
  ['accepted_an_offer', 'Accepted an offer'], ['shared_contact_details', 'Shared contact details'],
]
const COUNTS = ['Businesses', 'Searches', 'Inquiries', 'Requests']
const number = (value: number) => value.toLocaleString('en-PH')

const before = ({ current, previous }: { current: number; previous: number | null }) =>
  previous === null ? 'No earlier period to compare' : `${number(previous)} in the period before${current === previous ? ', the same' : current > previous ? `, ${number(current - previous)} more now` : `, ${number(previous - current)} fewer now`}`

/** A service or town people ask for but nobody offers is the first thing to act on. */
const rows = (list: MarketRow[]) => list.map((row) => [
  row.businesses === 0
    ? <span key="name" className="flex flex-wrap items-center gap-2">{row.name}<StatusPill status="pending" label="No business yet" /></span>
    : row.name,
  row.businesses, row.searches, row.inquiries, row.requests,
])

function Journey({ journey }: { journey: MarketReport['journey'] }) {
  if (journey.made === 0) return <p className="text-sm text-muted-foreground">No event requests in this period.</p>
  return (
    <ol className="grid max-w-3xl gap-4">
      {JOURNEY.map(([key, label]) => {
        const share = journey[key] / journey.made
        return (
          <li key={key} className="grid gap-1.5">
            <p className="flex items-baseline justify-between gap-4 text-sm">
              <span className="font-medium">{label}</span>
              <span className="tabular-nums"><span className="text-base font-semibold">{number(journey[key])}</span>{key !== 'made' && <span className="text-muted-foreground"> ({percent(share)})</span>}</span>
            </p>
            <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${share * 100}%` }} /></div>
          </li>
        )
      })}
    </ol>
  )
}

function Report({ data }: { data: MarketReport }) {
  const head = (first: string) => [first, ...COUNTS]
  return (
    <>
      <ReportSection id="changes-heading" title="Compared with the period before">
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {CHANGES.map(([key, label]) => <StatTile key={key} label={label} value={data.changes[key].current} detail={before(data.changes[key])} />)}
        </dl>
      </ReportSection>
      <ReportSection id="journey-heading" title="What became of event requests">
        <p className="-mt-2 text-sm text-muted-foreground">Requests made in this period, and how far they are today. Spam is left out.</p>
        <Journey journey={data.journey} />
      </ReportSection>
      <ReportSection id="supply-heading" title="Who offers what people ask for">
        <p className="-mt-2 max-w-prose text-sm text-muted-foreground">Most requested first, with the businesses there are today. An inquiry counts for the main service of the business that got it.</p>
        <ReportTable counts={COUNTS} caption="By service" head={head('Service')} rows={rows(data.services)} />
        <ReportTable counts={COUNTS} caption="By town" head={head('Town')} rows={rows(data.towns)} />
      </ReportSection>
    </>
  )
}

/** Market report (WP-5.4): recorded data only (BR-278). */
export function AdminMarketPage() {
  usePageTitle('Market report')
  const { data: me } = useMe()
  const { params, change } = useListParams()
  const days = params.get('days') === '90' ? 90 : 30
  const query = useQuery({ queryKey: [...marketReportKey, days], queryFn: () => getMarketReport(days), placeholderData: keepPreviousData })

  return (
    <AdminPage title="Market report" intro="Where demand grows, where requests stop, and which services or towns need more businesses."
      actions={me?.permissions.includes('data.export') && <Button asChild variant="outline" className="h-11"><a href={marketCsvUrl(days)} download><DownloadIcon aria-hidden="true" />Download CSV</a></Button>}>
      <ReportTabs />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <StatusChips label="Period" value={String(days)} options={[['30', 'Last 30 days'], ['90', 'Last 90 days']]} onChange={(value) => change({ days: value === '90' ? value : '' }, { replace: true })} />
        <p className="min-h-5 text-sm text-muted-foreground">{query.data && `${formatDate(query.data.from)} to ${formatDate(query.data.to)}`}</p>
      </div>
      {query.isPending && <Loading label="Loading the report…" className="grid gap-6"><SkeletonStats count={6} /><SkeletonText lines={5} className="gap-3 rounded-lg border border-border p-4" /></Loading>}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.data && <Updating busy={query.isPlaceholderData} className="grid gap-6"><Report data={query.data} /></Updating>}
    </AdminPage>
  )
}

export default AdminMarketPage
