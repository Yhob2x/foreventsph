import { useMutation, useQuery } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { SectionCard } from '@/components/supplier/section-card'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { resendVerificationEmail } from '@/lib/auth/api'
import { getSupplierStats, type SupplierStats } from '@/lib/supplier/stats-api'

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft — not visible to customers',
  pending_review: 'Waiting for review',
  published: 'Published',
  suspended: 'Suspended',
}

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
    <div className="mt-10">
      <SectionCard id="performance" title="Last 30 days" description="Views and Messenger opens are counted once per visitor per day. Your own visits are not counted.">
        {body}
      </SectionCard>
    </div>
  )
}

/** Supplier overview: status, last-30-days numbers (WP-2.8) and next steps. */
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
      <p className="mt-1 text-sm text-muted-foreground">Signed in as {me.name}</p>
      {business && (
        <p className="mt-2 text-sm">
          Profile status: <span className="font-medium">{STATUS_LABEL[business.status] ?? business.status}</span>
        </p>
      )}

      {business && <PerformanceSection businessId={business.id} />}

      <section aria-labelledby="next-heading" className="mt-10">
        <h3 id="next-heading" className="text-lg font-medium">
          What&apos;s next
        </h3>
        <p className="mt-2 text-muted-foreground">
          Add your photos, services and packages, then start verification. An admin reviews your business before it
          is published. Customers&apos; inquiries arrive in the Inquiries tab.
        </p>
      </section>
    </div>
  )
}

export default SupplierOverviewPage
