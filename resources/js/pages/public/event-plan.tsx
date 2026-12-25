import { Link, router } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { FlagIcon, MapPinIcon, ShareIcon } from 'dafyn'
import { useEffect, useState } from 'react'
import { EventIcon } from '@/components/event-plans/plan-cover'
import { PlanContentView } from '@/components/event-plans/plan-content-view'
import { UsePlanDialog } from '@/components/event-plans/use-plan-dialog'
import { PageLoadError } from '@/components/public/page-load-error'
import { ReportDialog } from '@/components/public/report-dialog'
import { Loading, SkeletonImage, SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePublicSeo } from '@/hooks/use-public-seo'
import { useSearchParams } from '@/hooks/use-search-params'
import { formatDate } from '@/lib/admin/format'
import { eventPlanKeys, getPublishedPlan, recordPlanView } from '@/lib/event-plans'
import { shareLink } from '@/lib/public/share'

/** One published plan (WP-6.1). `?use=1` opens "Use this plan" when someone comes back from signing in. */
export function EventPlanPage({ slug }: { slug: string }) {
  const query = useQuery({ queryKey: eventPlanKeys.publishedPlan(slug), queryFn: () => getPublishedPlan(slug) })
  const plan = query.data
  const me = useMe()
  const [params, setParams] = useSearchParams()
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID())
  const [reporting, setReporting] = useState(false)
  const [note, setNote] = useState('')
  usePublicSeo(plan?.title ?? 'Event plan', plan ? `${plan.event_type.name} plan shared by ${plan.creator_name}. Use it as the start of your own plan.` : '')

  const loaded = !!plan
  useEffect(() => {
    // The server counts one visit per person and day; a failed count is nobody's problem here.
    if (loaded) recordPlanView(slug).catch(() => undefined)
  }, [loaded, slug])

  if (query.isPending) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Loading label="Loading the plan…"><SkeletonText lines={3} className="max-w-xl gap-2" /><SkeletonImage className="mt-8 max-h-[32rem] rounded-xl" /><SkeletonText lines={6} className="mt-8 gap-2" /></Loading>
      </div>
    )
  }
  if (!plan) return <PageLoadError error={query.error} title="Plan not found" text="This plan is not shared, or no longer shared." back="Explore suppliers" onRetry={() => void query.refetch()} />

  const asking = params.get('use') === '1'
  const setAsking = (open: boolean) => setParams(open ? { use: '1' } : {}, { replace: true })
  const start = () => {
    if (!me.data) router.visit(`/sign-in?redirect=${encodeURIComponent(`/event-plans/${slug}?use=1`)}`)
    else setAsking(true)
  }

  return (
    <article className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/event-plans" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-strong underline-offset-4 hover:underline">All event plans</Link>
      <header className="mt-2 flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-3xl font-semibold tracking-tight break-words text-balance">{plan.title}</h1>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
            <li className="inline-flex items-center gap-1.5"><EventIcon type={plan.event_type.slug} className="size-5 shrink-0" />{plan.event_type.name}</li>
            {plan.location && <li className="inline-flex items-center gap-1.5"><MapPinIcon aria-hidden="true" className="size-5 shrink-0" />{plan.location.name}</li>}
          </ul>
          <p className="mt-1 break-words text-muted-foreground">Shared by {plan.creator_name}{plan.published_at && ` on ${formatDate(plan.published_at)}`}{plan.copies > 0 && ` · Used by ${plan.copies.toLocaleString('en-PH')} ${plan.copies === 1 ? 'person' : 'people'}`}</p>
          {!plan.is_listed && <p className="mt-3 rounded-lg bg-muted px-4 py-3 text-sm">Unlisted: only people with the link can see this plan. It has not been checked by foreventsPh.</p>}
        </div>
        <div className="grid w-full gap-1 sm:w-auto">
          <div className="flex flex-wrap gap-3">
            <Button type="button" className="h-11 flex-1 px-6 sm:flex-none" disabled={me.isPending} onClick={start}>Use this plan</Button>
            <Button type="button" variant="outline" className="h-11 px-5" onClick={async () => setNote(await shareLink(plan.title, `${window.location.origin}/event-plans/${encodeURIComponent(slug)}`))}><ShareIcon aria-hidden="true" />Share</Button>
          </div>
          {/* Always mounted so screen readers announce the text when it changes. */}
          <p role="status" className="min-h-5 text-sm text-muted-foreground">{note}</p>
        </div>
      </header>

      <div className="mt-6"><PlanContentView content={plan} eventType={plan.event_type.slug} /></div>

      <footer className="mt-10 border-t border-border pt-6">
        <p className="max-w-prose text-sm text-muted-foreground">This plan shows one person’s choices. Prices, availability and services can differ for your event, so ask each supplier.</p>
        <button type="button" onClick={() => setReporting(true)} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground underline-offset-4 hover:underline"><FlagIcon aria-hidden="true" className="size-4" />Report this plan</button>
      </footer>

      {asking && me.data && <UsePlanDialog plan={plan} me={me.data} requestKey={requestKey} onNewKey={() => setRequestKey(crypto.randomUUID())} onClose={() => setAsking(false)} />}
      {reporting && <ReportDialog target={{ type: 'event_plan', slug }} subject="this plan" onClose={() => setReporting(false)} />}
    </article>
  )
}

export default EventPlanPage
