import { Link, router } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarIcon, MapPinIcon, UsersIcon, WalletIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { Pagination } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonCards, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useSearchParams } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import { isFirstLoad, keepPreviousOf } from '@/lib/keep-previous'
import { leadsKey } from '@/lib/supplier/api'
import { applyToJob, jobsKey, listJobs, type OpenJob, type OpenJobPage } from '@/lib/supplier/jobs-api'

const date = (value: string) => new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(new Date(value.length === 10 ? `${value}T00:00:00` : value))
const selectClass = 'mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-base font-normal sm:text-sm'

/** Why this business can only look, with the next step. */
function Blocked({ reason, slug }: { reason: NonNullable<OpenJobPage['meta']['blocked']>; slug: string }) {
  const link = (to: string, label: string) => <Link href={`/supplier/${slug}${to}`} className="font-semibold text-brand-strong underline">{label}</Link>
  const text: Record<typeof reason, ReactNode> = {
    not_verified: <>Only verified businesses can apply. {link('/verification', 'Get verified to apply')}</>,
    not_published: <>Your business is not public yet. {link('', 'Publish it to apply')}</>,
    monthly_limit: <>You reached this month's limit of leads. You can apply again next month.</>,
    suspended: <>Your business is suspended, so it can't see or apply to jobs. {link('/dashboard', 'See what you can do')}</>,
  }
  return <p className="mt-5 rounded-lg border border-primary/30 bg-primary/5 p-4 text-sm">{text[reason]}</p>
}

function JobCard({ job, action }: { job: OpenJob; action?: ReactNode }) {
  const facts = [[CalendarIcon, 'Event date', date(job.event_date)], [MapPinIcon, 'Town or city', job.location ?? 'Not specified'], [UsersIcon, 'Guests', `${job.guest_count.toLocaleString('en-PH')} guests`], [WalletIcon, 'Budget', job.budget_band ?? 'No budget given']] as const
  return (
    <li className="flex flex-col rounded-lg border border-border p-5">
      <h3 className="text-lg font-semibold">{job.category.name} for a {job.event_type ?? 'event'}</h3>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {facts.map(([Icon, label, value]) => (
          <div key={label} className="flex items-center gap-2"><dt><Icon aria-hidden="true" className="size-4 text-muted-foreground" /><span className="sr-only">{label}</span></dt><dd>{value}</dd></div>
        ))}
      </dl>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
        <p className="text-sm text-muted-foreground"><span className="font-semibold text-foreground">{job.places_left} of {job.places} places left</span><br />Posted {date(job.posted_at)}</p>
        {action}
      </div>
    </li>
  )
}

/** Open jobs (WP-8.1): requests for the services this business offers, whose customer lets other suppliers apply. */
export function OpenJobs({ business }: { business: { id: string; slug: string } }) {
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const filters = { category: params.get('service') || undefined, location: params.get('town') || undefined, page: Math.max(1, Math.trunc(Number(params.get('page'))) || 1) }
  const query = useQuery({ queryKey: [...jobsKey(business.id), filters], queryFn: () => listJobs(business.id, filters), placeholderData: keepPreviousOf(jobsKey(business.id)) })
  const apply = useMutation({
    mutationFn: (job: OpenJob) => applyToJob(business.id, job),
    onSuccess: (lead) => {
      void client.invalidateQueries({ queryKey: leadsKey(business.id) })
      router.visit(`/supplier/${business.slug}/leads?lead=${lead}`)
    },
    onSettled: () => void client.invalidateQueries({ queryKey: jobsKey(business.id) }),
  })
  const show = (next: { service?: string; town?: string; page?: number }) => {
    apply.reset()
    const all = { view: 'jobs', service: filters.category, town: filters.location, ...next, page: next.page && next.page > 1 ? String(next.page) : undefined }
    setParams(Object.fromEntries(Object.entries(all).filter((entry): entry is [string, string] => !!entry[1])))
  }
  const clear = () => show({ service: undefined, town: undefined })

  if (isFirstLoad(query) && !query.isError) return <div className="mt-6"><SkeletonCards label="Loading jobs…" className="lg:grid-cols-2" /></div>
  if (!query.data) return <div className="mt-6"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>

  const { data: jobs, meta } = query.data
  const filtered = !!(filters.category || filters.location)
  const busy = apply.isPending || apply.isSuccess // until the lead opens
  // A choice from the address that has no job now still shows, so the menu says what is filtered.
  const options = (list: { slug: string; name: string }[], chosen?: string) => chosen && !list.some((item) => item.slug === chosen) ? [...list, { slug: chosen, name: chosen.replaceAll('-', ' ') }] : list

  return (
    <>
      <p className="mt-4 text-sm text-muted-foreground">Customers looking for your services who let other suppliers apply. Apply with a proposal; it is free. You see the customer's contact details only if they choose you.</p>
      {meta.blocked && <Blocked reason={meta.blocked} slug={business.slug} />}
      {(filtered || meta.categories.length > 1 || meta.locations.length > 1) && (
        <div className="mt-5 grid gap-4 sm:max-w-xl sm:grid-cols-2">
          <label className="text-sm font-medium">Service
            <select value={filters.category ?? ''} onChange={(event) => show({ service: event.target.value })} className={selectClass}>
              <option value="">All your services</option>
              {options(meta.categories, filters.category).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Town or city
            <select value={filters.location ?? ''} onChange={(event) => show({ town: event.target.value })} className={selectClass}>
              <option value="">All of Negros</option>
              {options(meta.locations, filters.location).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
        </div>
      )}
      {apply.isError && <div className="mt-5"><FormAlert error={toApiError(apply.error)} /></div>}
      {query.isError && <div className="mt-5"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div>}
      {jobs.length === 0 ? meta.blocked !== 'suspended' && (
        <div className="mt-6 rounded-lg border border-border p-5 sm:p-6">
          <h3 className="text-lg font-medium">{meta.total > 0 ? `There is no page ${filters.page}` : filtered ? 'No open jobs for this choice' : 'No open jobs for your services right now'}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{filtered || meta.total > 0 ? 'Try another service or town.' : 'New ones show here. Requests that match your services and area still come to you by themselves.'}</p>
          {meta.total > 0 ? <Button type="button" variant="outline" className="mt-4 h-11 px-5" onClick={() => show({ page: 1 })}>Go to the first page</Button>
            : filtered && <Button type="button" variant="outline" className="mt-4 h-11 px-5" onClick={clear}>Clear filters</Button>}
        </div>
      ) : (
        <Updating busy={query.isPlaceholderData}>
          <ul aria-label="Open jobs" className="mt-6 grid gap-4 lg:grid-cols-2">
            {jobs.map((job) => (
              <JobCard key={`${job.request}-${job.category.slug}`} job={job} action={meta.blocked === null && (
                <Button type="button" className="h-11 px-6" disabled={busy} onClick={() => apply.mutate(job)}>
                  {busy && apply.variables === job ? 'Opening…' : 'Apply'}{' '}<span className="sr-only">for {job.category.name}, {date(job.event_date)}</span>
                </Button>
              )} />
            ))}
          </ul>
        </Updating>
      )}
      <div className="mt-6"><Pagination meta={meta} page={filters.page} noun={['job', 'jobs']} onPage={(page) => show({ page })} /></div>
    </>
  )
}
