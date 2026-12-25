import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { billingKey, fetchBilling, plansOpen } from '@/lib/supplier/billing'

/** Why a Pro tool cannot be used now. The link shows only while a plan can be paid for (WP-4.8). */
export function ComesWithPro({ businessId, text = 'Comes with Pro.' }: { businessId: string; text?: string }) {
  const { active } = useActiveBusiness()
  const billing = useQuery({ queryKey: billingKey(businessId), queryFn: () => fetchBilling(businessId) })
  if (active?.status === 'suspended') return <p className="text-sm font-medium">Not available while your business is suspended.</p>
  return (
    <p className="text-sm font-medium">
      {text}{' '}
      {active && plansOpen(billing.data) && <Link href={`/supplier/${active.slug}/plan`} className="inline-flex min-h-11 items-center text-brand-strong underline">{billing.data?.trial_offer ? `Try it free for ${billing.data.trial_offer.days} days` : 'See plans'}</Link>}
    </p>
  )
}
