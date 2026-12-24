import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { ActivityCard } from '@/components/supplier/activity-card'
import { RankingsCard } from '@/components/supplier/rankings-card'
import { BadgesSection, LevelSection } from '@/components/supplier/recognition-section'
import { SkeletonPanel } from '@/components/skeletons'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { usePageTitle } from '@/hooks/use-page-title'
import { getSupplierRankings, supplierRankingsKey } from '@/lib/supplier/rankings-api'

const link = 'inline-flex min-h-11 items-center text-brand-strong underline'

/**
 * "Your shares" (owner request 2026-12-24): visits the supplier's shared links brought (real, private count) and the
 * Promo Studio perk while a top-10 rank is held. Hidden numbers stay hidden: 0 shows a gentle hint, not a zero.
 */
function YourShares({ businessId, slug }: { businessId: string; slug: string }) {
  // Same cached answer as "Your rankings".
  const query = useQuery({ queryKey: supplierRankingsKey(businessId), queryFn: () => getSupplierRankings(businessId) })
  // An error is shown once, under "Your rankings".
  if (!query.data && query.isError) return null
  const { share_visits_30d: visits, places } = query.data ?? { share_visits_30d: 0, places: [] }
  return (
    <section aria-labelledby="shares-heading" className="mt-8">
      <h3 id="shares-heading" className="mb-3 text-lg font-medium">Your shares</h3>
      {!query.data ? <SkeletonPanel label="Loading your shares…" /> : <div className="grid gap-4 rounded-xl border border-border p-4 sm:p-6">
        {visits > 0
          ? <p className="font-medium">Thank you. Your shared links brought {visits.toLocaleString('en-PH')} {visits === 1 ? 'visit' : 'visits'} in the last 30 days.</p>
          : <p className="text-sm text-muted-foreground">When people open a link you shared, from your profile, a rank card, Best of the month or your website badge, the visits show here.</p>}
        <div className="border-t border-border pt-4 text-sm">
          {places.length > 0
            ? <p>Premium Promo Studio templates are open to you while you hold a top 10 rank. <Link href={`/supplier/${slug}/promo`} className={link}>Open Promo Studio</Link></p>
            : <p className="text-muted-foreground">While you hold any top 10 rank, premium Promo Studio templates are open to you. Designs you make stay yours.</p>}
        </div>
        <p className="text-xs text-muted-foreground">Only you see these numbers. Shares never change your rank or where you appear in search.</p>
      </div>}
    </section>
  )
}

/** Recognition tab: level, rankings, badges, private activity and shares, one column on phones. */
export function SupplierRecognitionPage() {
  usePageTitle('Recognition')
  const { active: business } = useActiveBusiness()
  if (!business) return null
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <h2 className="mb-6 text-2xl font-semibold tracking-tight">Recognition</h2>
      <LevelSection businessId={business.id} slug={business.slug} />
      <RankingsCard businessId={business.id} slug={business.slug} />
      <BadgesSection businessId={business.id} slug={business.slug} />
      <ActivityCard businessId={business.id} />
      <YourShares businessId={business.id} slug={business.slug} />
    </div>
  )
}

export default SupplierRecognitionPage
