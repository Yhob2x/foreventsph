import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { TrialButton } from '@/components/supplier/trial-button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useStartTrial } from '@/hooks/use-start-trial'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { billingKey, fetchBilling, plansOpen } from '@/lib/supplier/billing'

/** Why a Pro tool cannot be used now. The link shows only while a plan can be paid for (WP-4.8). */
export function ComesWithPro({ businessId, text = 'Comes with Pro.', linkOnly = false }: { businessId: string; text?: string; /** Beside a list, where nothing is being written: a link to the Plan page is enough. */ linkOnly?: boolean }) {
  const { active } = useActiveBusiness()
  const billing = useQuery({ queryKey: billingKey(businessId), queryFn: () => fetchBilling(businessId) })
  const trial = useStartTrial(businessId)
  if (active?.status === 'suspended') return <p className="text-sm font-medium">Not available while your business is suspended.</p>
  // Started here and not on the Plan page, so nothing being written is lost: the tool opens up in its place.
  if (billing.data?.trial_offer && !linkOnly) {
    return (
      <div className="grid justify-items-start gap-2">
        <p className="text-sm font-medium">{text}</p>
        <TrialButton offer={billing.data.trial_offer} trial={trial} />
        <p className="text-xs text-muted-foreground">No payment details needed. It ends by itself.</p>
        {trial.isError && <FormAlert error={withFieldMessage(trial.error)} />}
      </div>
    )
  }
  return (
    <p className="text-sm font-medium">
      {text}{' '}
      {active && (plansOpen(billing.data) || billing.data?.trial_offer) && <Link href={`/supplier/${active.slug}/plan`} className="inline-flex min-h-11 items-center text-brand-strong underline">See plans</Link>}
    </p>
  )
}
