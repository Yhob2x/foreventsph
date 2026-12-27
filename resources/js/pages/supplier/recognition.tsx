import { Link } from '@inertiajs/react'
import { ChevronLeftIcon } from 'dafyn'
import { ActivityCard } from '@/components/supplier/activity-card'
import { PromoConsentCard } from '@/components/supplier/promo-consent-card'
import { RankingsCard } from '@/components/supplier/rankings-card'
import { BadgesSection, LevelSection } from '@/components/supplier/recognition-section'
import { useActiveBusiness } from '@/hooks/use-active-business'

/** Recognition, opened from the Dashboard (WP-9.21): level, rankings, badges, private activity and the choice about foreventsPh posts. */
export function SupplierRecognitionPage() {
  const { active: business } = useActiveBusiness()
  if (!business) return null
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Link href={`/supplier/${business.slug}/dashboard`} className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ChevronLeftIcon aria-hidden="true" className="size-4" />Dashboard</Link>
      <h2 className="text-2xl font-semibold tracking-tight">Recognition</h2>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">Only you see your level and points. Your level, badges, points and plan never change your rank or your normal place in search.</p>
      <LevelSection businessId={business.id} slug={business.slug} />
      <RankingsCard businessId={business.id} slug={business.slug} />
      <BadgesSection businessId={business.id} />
      <ActivityCard businessId={business.id} />
      <PromoConsentCard businessId={business.id} />
    </div>
  )
}

export default SupplierRecognitionPage
