import { Link } from '@inertiajs/react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronRightIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness, useEntitlements } from '@/hooks/use-business'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { resendVerificationEmail } from '@/lib/auth/api'
import { getInquiries, getLeads, inquiriesKey, leadsKey } from '@/lib/supplier/api'
import { getSupplierStats, type SupplierStats } from '@/lib/supplier/stats-api'
import { businessStatusLabel, nextSteps } from '@/lib/supplier/status'

const INQUIRY_STATUS: [keyof SupplierStats['current']['inquiries'], string][] = [
  ['new', 'new'],
  ['viewed', 'viewed'],
  ['responded', 'responded'],
  ['closed', 'closed'],
]

type Card = { label: string; value: number; previous?: number; detail?: string }

/** "Up 25%" style change, only when there is a previous number to compare with. */
function change(value: number, previous: number) {
  const percent = Math.round(((value - previous) / previous) * 100)
  if (percent === 0) return 'Same as the previous 30 days'
  return `${percent > 0 ? 'Up' : 'Down'} ${Math.abs(percent)}% from the previous 30 days`
}

/** Last-30-days numbers (WP-2.8). Real recorded data only (BR-278): a card with nothing to show is hidden. */
function PerformanceSection({ businessId }: { businessId: string }) {
  const query = useQuery({ queryKey: ['supplier', 'businesses', businessId, 'stats', 30], queryFn: () => getSupplierStats(businessId) })

  let body
  if (query.isPending) body = <p role="status" className="text-sm text-muted-foreground">Loading your numbers…</p>
  else if (query.isError) body = <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />
  else {
    const { current, previous, saves, appreciations, response_rate: responseRate } = query.data
    const cards: Card[] = [
      { label: 'Profile views', value: current.profile_views, previous: previous.profile_views },
      { label: 'Photo views', value: current.photo_views, previous: previous.photo_views },
      { label: 'Messenger opens', value: current.contact_clicks, previous: previous.contact_clicks },
      {
        label: 'Inquiries',
        value: current.inquiries.total,
        previous: previous.inquiries.total,
        detail: INQUIRY_STATUS.filter(([key]) => current.inquiries[key] > 0).map(([key, label]) => `${current.inquiries[key]} ${label}`).join(' · '),
      },
      // Leads (WP-3.5): each event counted on the day it happened.
      { label: 'Leads received', value: current.leads.received, previous: previous.leads.received },
      { label: 'Leads viewed', value: current.leads.viewed, previous: previous.leads.viewed },
      { label: 'Leads declined', value: current.leads.declined, previous: previous.leads.declined },
      { label: 'Proposals sent', value: current.leads.proposals_sent, previous: previous.leads.proposals_sent },
      { label: 'Proposals accepted', value: current.leads.proposals_accepted, previous: previous.leads.proposals_accepted },
      { label: 'Contact shares', value: current.leads.contact_shares, previous: previous.leads.contact_shares, detail: 'Customers who shared their contact with you' },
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
              <span className="text-muted-foreground"> · last {responseRate.days} days · based on {responseRate.sample} inquiries and leads</span>
            </p>
          )}
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((card) => (
              <div key={card.label} className="rounded-md border border-border p-4">
                <dt className="text-sm text-muted-foreground">{card.label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums">{card.value.toLocaleString('en-PH')}</dd>
                {card.detail && <dd className="mt-1 text-sm text-muted-foreground">{card.detail}</dd>}
                {card.previous != null && card.previous > 0 && <dd className="mt-1 text-sm text-muted-foreground">{change(card.value, card.previous)}</dd>}
              </div>
            ))}
          </dl>
          </>
        )
  }

  return (
    <section aria-labelledby="performance-heading" className="mt-10">
      <h3 id="performance-heading" className="text-lg font-medium">Last 30 days</h3>
      <p className="mt-1 text-sm text-muted-foreground">Views and Messenger opens are counted once per visitor per day. Your own visits are not counted.</p>
      <div className="mt-3">{body}</div>
    </section>
  )
}

/** What to do now (REQ-M20-01): waiting customers first, then the profile, publication and verification. */
function NextStepsSection({ businessId, slug }: { businessId: string; slug: string }) {
  const business = useBusiness(businessId)
  const entitlements = useEntitlements(businessId)
  const inquiries = useQuery({ queryKey: [...inquiriesKey(businessId), 'new-count'], queryFn: () => getInquiries(businessId, { status: 'new' }) })
  const leads = useQuery({ queryKey: [...leadsKey(businessId), 'new-count'], queryFn: () => getLeads(businessId, { status: 'delivered' }) })
  const queries = [business, entitlements, inquiries, leads]
  const failed = queries.find((query) => query.isError)

  let body
  if (failed) body = <FormAlert error={toApiError(failed.error)} onRetry={() => queries.forEach((query) => { if (query.isError) void query.refetch() })} />
  else if (!business.data || !entitlements.data || !inquiries.data || !leads.data) body = <p role="status" className="text-sm text-muted-foreground">Checking what needs your attention…</p>
  else {
    const steps = nextSteps(business.data, {
      inquiries: inquiries.data.meta.total, leads: leads.data.meta.total, photos: entitlements.data.limits.portfolio_photos.used,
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

/** The current plan and how much of each limit is used (M26). No paid plan exists yet, so nothing is offered. */
function PlanSection({ businessId }: { businessId: string }) {
  const { data } = useEntitlements(businessId)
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

/** Supplier overview: status, what needs attention, last-30-days numbers (WP-2.8) and plan limits. */
export function SupplierOverviewPage() {
  usePageTitle('Supplier dashboard')
  const { data: me } = useMe()
  // The business chosen in the profile (slug or ?business=), not simply the first one.
  const { active: business } = useActiveBusiness()

  const resend = useMutation({ mutationFn: () => resendVerificationEmail() })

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
          <NextStepsSection businessId={business.id} slug={business.slug} />
          <PerformanceSection businessId={business.id} />
          <PlanSection businessId={business.id} />
        </>
      )}
    </div>
  )
}

export default SupplierOverviewPage
