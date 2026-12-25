import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRightIcon } from 'dafyn'
import { useEffect, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { useNewCounts } from '@/components/supplier/new-counts'
import { ProWindow } from '@/components/supplier/pro-window'
import { PublishCard } from '@/components/supplier/publish-card'
import { DecisionCard } from '@/components/moderation/decision-card'
import { DailyTrend } from '@/components/supplier/stats/daily-trend'
import { InquiriesByPackage, TopWork } from '@/components/supplier/stats/plan-insights'
import { Loading, SkeletonDashboard, SkeletonPanel, SkeletonRows, SkeletonText, Updating } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness, useBusinessSaved, useEntitlements } from '@/hooks/use-business'
import { useMe } from '@/hooks/use-me'
import { toApiError } from '@/lib/api'
import { keepPreviousOf } from '@/lib/keep-previous'
import { resendVerificationEmail } from '@/lib/auth/api'
import { askBusinessReview } from '@/lib/supplier/api'
import { getSupplierStats, statsCsvUrl, type SupplierStats } from '@/lib/supplier/stats-api'
import { getPoints, pointsKey } from '@/lib/supplier/points-api'
import { getSupplierRankings, supplierRankingsKey } from '@/lib/supplier/rankings-api'
import { getRecognition, recognitionKey } from '@/lib/supplier/recognition-api'
import { billingKey, fetchBilling, markProWindow, pesoExact, planDifferences, STATS_DAYS, type Billing } from '@/lib/supplier/billing'
import { businessStatusLabel, nextSteps } from '@/lib/supplier/status'

const INQUIRY_STATUS: [keyof SupplierStats['current']['inquiries'], string][] = [
  ['new', 'new'],
  ['viewed', 'viewed'],
  ['responded', 'responded'],
  ['closed', 'closed'],
]

type Card = { label: string; value: number; previous?: number; detail?: string }

/** "Up 25% from 8 in the previous 30 days", only when there is a previous number to compare with. */
function change(value: number, previous: number, days: number) {
  const percent = Math.round(((value - previous) / previous) * 100)
  const before = previous.toLocaleString('en-PH')
  if (percent === 0) return `Same as the previous ${days} days (${before})`
  return `${percent > 0 ? 'Up' : 'Down'} ${Math.abs(percent)}% from ${before} in the previous ${days} days`
}

const LEVELS = ['basic', 'standard', 'advanced']

/** The offered plan that unlocks an analytics level: only while paid plans are offered, the same source as UpgradeBand. */
function planWith(billing: Billing | undefined, level: string) {
  if (!billing?.payment_instructions) return undefined
  return billing.plans.find((plan) => !plan.is_default && LEVELS.indexOf(plan.limits.analytics_level) >= LEVELS.indexOf(level))?.name
}

const PERIOD_LABEL: Record<number, string> = { 30: '30 days', 90: '90 days', 365: '1 year' }

/**
 * Numbers for the chosen period (WP-2.8; periods per plan since WP-4.2). Real recorded data only (BR-278):
 * a card with nothing to show is hidden.
 */
function PerformanceSection({ businessId, periods, billing }: { businessId: string; periods: number[]; billing?: Billing }) {
  const [chosen, setDays] = useState(30)
  // The server decides the periods; if it refuses a longer one (plan changed), show 30 days.
  const query = useQuery({
    queryKey: ['supplier', 'businesses', businessId, 'stats', chosen],
    queryFn: () => getSupplierStats(businessId, chosen).catch((error: unknown) =>
      chosen !== 30 && toApiError(error).status === 422 ? getSupplierStats(businessId, 30) : Promise.reject(error)),
    placeholderData: keepPreviousOf(['supplier', 'businesses', businessId, 'stats']),
  })
  const days = query.data?.days ?? chosen
  const pressed = query.isPlaceholderData ? chosen : days

  let body
  if (!query.data) body = query.isError ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <SkeletonDashboard label="Loading your numbers…" />
  else {
    const { current, saves, appreciations, response_rate: responseRate, daily, level } = query.data
    const previous = query.data.previous ?? undefined
    const pro = level === 'basic' ? planWith(billing, 'standard') : undefined
    const premium = level !== 'advanced' ? planWith(billing, 'advanced') : undefined
    const cards: Card[] = [
      { label: 'Profile views', value: current.profile_views, previous: previous?.profile_views },
      { label: 'Photo views', value: current.photo_views, previous: previous?.photo_views },
      { label: 'Messenger opens', value: current.contact_clicks, previous: previous?.contact_clicks },
      {
        label: 'Inquiries',
        value: current.inquiries.total,
        previous: previous?.inquiries.total,
        detail: INQUIRY_STATUS.filter(([key]) => current.inquiries[key] > 0).map(([key, label]) => `${current.inquiries[key]} ${label}`).join(' · '),
      },
      // Leads (WP-3.5): each event counted on the day it happened.
      { label: 'Leads received', value: current.leads.received, previous: previous?.leads.received },
      { label: 'Leads viewed', value: current.leads.viewed, previous: previous?.leads.viewed },
      { label: 'Leads declined', value: current.leads.declined, previous: previous?.leads.declined },
      { label: 'Proposals sent', value: current.leads.proposals_sent, previous: previous?.leads.proposals_sent },
      { label: 'Proposals accepted', value: current.leads.proposals_accepted, previous: previous?.leads.proposals_accepted },
      { label: 'Contact shares', value: current.leads.contact_shares, previous: previous?.leads.contact_shares, detail: 'Customers who shared their contact with you' },
      { label: 'Saves', value: saves, detail: 'Total so far' },
      { label: 'Appreciations', value: appreciations, detail: 'Total so far' },
    ].filter((card) => card.value > 0 || (card.previous ?? 0) > 0)

    body = cards.length === 0 && !responseRate
      ? <p className="text-sm text-muted-foreground">Numbers appear here once customers visit your profile.</p>
      : (
          <>
          {responseRate && (
            <p className="mb-3 text-sm">
              <span className="font-medium">Response rate {Math.round(responseRate.rate * 100)}%</span>
              <span className="text-muted-foreground"> · last {responseRate.days} days · based on {responseRate.sample} inquiries and leads, guests left out</span>
            </p>
          )}
          {/* Cards grow, so a last row of one or two fills the width instead of leaving a hole. */}
          <dl className="flex flex-wrap gap-3">
            {cards.map((card) => (
              <div key={card.label} className="min-w-0 grow basis-[40%] rounded-md border border-border p-3 sm:p-4 lg:basis-[30%]">
                <dt className="text-sm text-muted-foreground">{card.label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{card.value.toLocaleString('en-PH')}</dd>
                {card.detail && <dd className="mt-1 text-sm text-muted-foreground">{card.detail}</dd>}
                {card.previous != null && card.previous > 0 && <dd className="mt-1 text-sm text-muted-foreground">{change(card.value, card.previous, days)}</dd>}
              </div>
            ))}
          </dl>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <DailyTrend label="Profile views" unit="profile views" points={daily.map((row) => ({ date: row.date, value: row.profile_views }))} />
            <DailyTrend label="Messenger opens" unit="Messenger opens" points={daily.map((row) => ({ date: row.date, value: row.contact_clicks }))} />
          </div>
          {query.data.top_work && query.data.inquiries_by_package && (
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <TopWork items={query.data.top_work} />
              <InquiriesByPackage rows={query.data.inquiries_by_package} />
            </div>
          )}
          {level === 'advanced' && (
            <Button asChild variant="outline" size="lg" className="mt-6">
              <a href={statsCsvUrl(businessId)} download>Download daily numbers (CSV)</a>
            </Button>
          )}
          {(pro || premium) && (
            <ul className="mt-6 grid gap-1 text-sm text-muted-foreground">
              {pro && <li>Comparison with the previous period, top work and inquiries per package: Available with {pro}</li>}
              {premium && <li>Download of your daily numbers (CSV): Available with {premium}</li>}
            </ul>
          )}
          </>
        )
  }

  return (
    <section aria-labelledby="performance-heading" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="performance-heading" className="text-lg font-medium">Last {PERIOD_LABEL[days] ?? `${days} days`}</h3>
        {periods.length > 1 && (
          <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
            {periods.map((value) => (
              <Button key={value} type="button" size="lg" variant={value === pressed ? 'default' : 'outline'} aria-pressed={value === pressed} onClick={() => setDays(value)}>
                {PERIOD_LABEL[value] ?? `${value} days`}
              </Button>
            ))}
          </div>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Views and Messenger opens are counted once per visitor per day. Your own visits are not counted.</p>
      <Updating busy={query.isPlaceholderData} className="mt-3">{body}</Updating>
    </section>
  )
}

/** What to do now (REQ-M20-01): waiting customers first, then the profile, publication and verification. */
function NextStepsSection({ businessId, slug }: { businessId: string; slug: string }) {
  const business = useBusiness(businessId)
  const entitlements = useEntitlements(businessId)
  const { inquiries, leads } = useNewCounts(businessId)
  const queries = [business, entitlements, inquiries, leads]
  const failed = queries.find((query) => query.isError && !query.data)
  // Nothing to do while suspended: the banner on top says why.
  if (business.data?.status === 'suspended') return null

  let body
  if (failed) body = <FormAlert error={toApiError(failed.error)} onRetry={() => queries.forEach((query) => { if (query.isError) void query.refetch() })} />
  else if (!business.data || !entitlements.data || !inquiries.data || !leads.data) body = <SkeletonRows label="Checking what needs your attention…" boxed={false} />
  else {
    const steps = nextSteps(business.data, {
      inquiries: inquiries.data.meta.total, leads: leads.data.meta.total,
      inquiryMessages: inquiries.data.meta.unread_messages ?? 0, leadMessages: leads.data.meta.unread_messages ?? 0, photos: entitlements.data.limits.portfolio_photos.used,
    })
    body = steps.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is waiting for you. New inquiries and leads appear here.</p> : (
      <ul className="divide-y divide-border border-y border-border">
        {steps.map((step) => {
          const text = <span className="min-w-0 flex-1"><span className="block font-medium">{step.title}</span><span className="block text-sm text-muted-foreground">{step.text}</span></span>
          return (
            <li key={step.key}>
              {step.tab === undefined ? <div className="flex py-3">{text}</div> : (
                <Link href={`/supplier/${slug}${step.tab}`} className="flex items-center gap-3 py-3 hover:text-brand-strong">
                  {text}<ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    )
  }
  return (
    <section aria-labelledby="next-heading" className="mt-8">
      <h3 id="next-heading" className="mb-3 text-lg font-medium">What&apos;s next</h3>
      {body}
    </section>
  )
}

/** Submit for review from the dashboard (audit 2026-12-24 §2), not only from the Verification tab. */
function GoLive({ businessId }: { businessId: string }) {
  const { data } = useBusiness(businessId)
  return data ? <div className="mt-8 empty:hidden"><PublishCard business={data} level={3} /></div> : null
}

/** Decisions against the business with their reason, first on the dashboard (O-05). */
function Decisions({ businessId }: { businessId: string }) {
  const { data } = useBusiness(businessId)
  const saved = useBusinessSaved()
  if (!data || data.decisions.length === 0) return null
  return (
    <section aria-labelledby="decisions-heading" className="mt-8">
      <h3 id="decisions-heading" className="mb-3 text-lg font-medium">Decisions by foreventsPh</h3>
      <div className="grid gap-3">
        {data.decisions.map((decision) => (
          <DecisionCard key={decision.id} decision={decision}
            onAsk={data.role === 'owner' ? async (message) => saved(await askBusinessReview(businessId, decision.id, message)) : undefined} />
        ))}
      </div>
    </section>
  )
}

/** The current plan and how much of each limit is used (M26). */
function PlanSection({ businessId }: { businessId: string }) {
  const { data, isPending } = useEntitlements(businessId)
  if (isPending) return <div className="mt-10"><SkeletonPanel label="Loading your plan…" lines={2} /></div>
  if (!data) return null
  const limits = [
    { label: 'Photos and videos', ...data.limits.portfolio_photos },
    { label: 'Service areas', ...data.limits.service_areas },
  ]
  return (
    <section aria-labelledby="plan-heading" className="mt-10">
      <h3 id="plan-heading" className="text-lg font-medium">{data.plan.name} plan</h3>
      <dl className="mt-3 grid gap-5 sm:grid-cols-2">
        {limits.map(({ label, used, max }) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-medium tabular-nums">{max === null ? `${used} used, no limit` : `${used} of ${max} used`}</dd>
            {max !== null && max > 0 && (
              <dd aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (used / max) * 100)}%` }} />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Plans above the current one and what each adds; empty while payments are closed. */
function offersOf(billing: Billing) {
  const at = billing.plans.findIndex((plan) => plan.is_current)
  if (!billing.payment_instructions || at < 0) return []
  return billing.plans.slice(at + 1)
    .filter((plan) => !plan.is_default)
    .map((plan) => ({ plan, differences: planDifferences(plan, billing.plans[at]) }))
    .filter((offer) => offer.differences.length > 0)
}

/**
 * A calm, labeled note about higher plans (WP-4.2): only plans above the current one, only while payments are open,
 * and only the concrete differences the server enforces.
 */
function UpgradeBand({ billing, business }: { billing: Billing; business: { id: string; slug: string; name: string } }) {
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  // Kept while the window is open: starting the trial there changes the plan, and then nothing is left to offer.
  const [shown, setShown] = useState(billing)
  if (!open && shown !== billing) setShown(billing)
  // By itself once per business (WP-4.8), never over another dialog or something being written.
  useEffect(() => {
    if (!billing.pro_window || document.querySelector('[role="dialog"], [role="alertdialog"]') || document.activeElement?.matches('input, textarea, select')) return
    // oxlint-disable-next-line react/set-state-in-effect
    setOpen(true)
    client.setQueryData<Billing>(billingKey(business.id), (old) => old && { ...old, pro_window: false })
    void markProWindow(business.id).catch(() => undefined) // it may open once more, nothing else
  }, [billing.pro_window, business.id, client])
  const offers = offersOf(shown)
  if (offers.length === 0) return null
  return (
    <section aria-labelledby="upgrade-heading" className="mt-10 rounded-lg border border-border bg-muted/50 p-5">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground">foreventsPh plans</p>
      <h3 id="upgrade-heading" className="mt-1 font-semibold">More with a paid plan</h3>
      <ul className="mt-2 grid gap-2 text-sm">
        {offers.map(({ plan, differences }) => (
          <li key={plan.code}>
            <span className="font-medium">{plan.name}, {pesoExact(plan.price_monthly)} per month:</span> {differences.slice(0, 3).join(' · ')}{differences.length > 3 && ` · plus ${differences.length - 3} more ${differences.length === 4 ? 'benefit' : 'benefits'}`}
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="button" size="lg" onClick={() => setOpen(true)}>See what {offers[0].plan.name} does</Button>
        <Button asChild variant="outline" size="lg">
          <Link href={`/supplier/${business.slug}/plan`}>See plans</Link>
        </Button>
      </div>
      {open && <ProWindow business={business} billing={shown} plan={offers[0].plan} onClose={() => setOpen(false)} />}
    </section>
  )
}

/** One compact line of the Recognition tab: level, best rank held now, points this week. Same cached answers as the tab. */
function RecognitionSummary({ businessId, slug }: { businessId: string; slug: string }) {
  const recognition = useQuery({ queryKey: recognitionKey(businessId), queryFn: () => getRecognition(businessId) })
  const rankings = useQuery({ queryKey: supplierRankingsKey(businessId), queryFn: () => getSupplierRankings(businessId) })
  const points = useQuery({ queryKey: pointsKey(businessId), queryFn: () => getPoints(businessId) })
  const best = rankings.data?.places.reduce<(typeof rankings.data.places)[number] | undefined>((top, place) => (!top || place.rank < top.rank ? place : top), undefined)
  const stats = [
    { label: 'Level', query: recognition, value: recognition.data?.level.name },
    { label: 'Best rank', query: rankings, value: rankings.data && (best ? `#${best.rank} in ${best.title}` : 'Not in a top 10 yet') },
    { label: 'Points this week', query: points, value: points.data && String(points.data.this_week) },
  ]
  return (
    <section aria-labelledby="recognition-summary-heading" className="mt-10">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h3 id="recognition-summary-heading" className="text-lg font-medium">Recognition</h3>
        <Link href={`/supplier/${slug}/recognition`} aria-label="See all recognition" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-strong underline">
          See all<ChevronRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <dl className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-3 sm:p-6">
        {stats.map((stat) => (
          <div key={stat.label} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="font-semibold">{stat.value ?? (stat.query.isError ? 'Not available' : <Loading label={`Loading ${stat.label.toLowerCase()}…`}><SkeletonText className="w-24 py-0.5" /></Loading>)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Supplier overview: status, what needs attention, last-30-days numbers (WP-2.8) and plan limits. */
export function SupplierOverviewPage() {
  const { data: me } = useMe()
  // The business chosen in the profile (slug or ?business=), not simply the first one.
  const { active: business } = useActiveBusiness()

  const resend = useMutation({ mutationFn: () => resendVerificationEmail() })
  const billing = useQuery({ queryKey: billingKey(business?.id ?? ''), queryFn: () => fetchBilling(business!.id), enabled: !!business })
  const level = billing.data?.plans.find((plan) => plan.is_current)?.limits.analytics_level

  if (!me) return null

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      {!me.email_verified && (
        <section aria-labelledby="verify-heading" className="mb-8 rounded-md border border-border bg-muted px-4 py-4">
          <h2 id="verify-heading" className="font-medium">
            Verify your email address
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            We sent a link to {me.email}. Verify it so customers&apos; inquiries can reach you.
          </p>
          {resend.isSuccess ? (
            <p role="status" className="mt-3 text-sm">
              {resend.data}
            </p>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="mt-3 h-11"
              disabled={resend.isPending}
              onClick={() => resend.mutate()}
            >
              {resend.isPending ? 'Sending…' : 'Send a new link'}
            </Button>
          )}
          {resend.isError && (
            <div className="mt-3">
              <FormAlert error={toApiError(resend.error)} />
            </div>
          )}
        </section>
      )}

      <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
      {business && (
        <p className="mt-1 text-sm">
          Profile status: <span className="font-medium">{businessStatusLabel(business.status)}</span>
        </p>
      )}

      {business && (
        <>
          <Decisions businessId={business.id} />
          <GoLive businessId={business.id} />
          <NextStepsSection businessId={business.id} slug={business.slug} />
          <RecognitionSummary businessId={business.id} slug={business.slug} />
          <PerformanceSection businessId={business.id} periods={STATS_DAYS[level ?? 'basic'] ?? [30]} billing={billing.data} />
          <PlanSection businessId={business.id} />
          {billing.data && business.status !== 'suspended' && <UpgradeBand key={business.id} billing={billing.data} business={business} />}
        </>
      )}
    </div>
  )
}

export default SupplierOverviewPage
