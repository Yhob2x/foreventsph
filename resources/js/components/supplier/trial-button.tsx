import { Button } from '@/components/ui/button'
import type { useStartTrial } from '@/hooks/use-start-trial'
import type { Billing } from '@/lib/supplier/billing'

export function TrialButton({ offer, trial }: { offer: NonNullable<Billing['trial_offer']>; trial: ReturnType<typeof useStartTrial> }) {
  return <Button type="button" size="lg" className="w-full" disabled={trial.isPending} onClick={() => trial.mutate()}>{trial.isPending ? 'Starting…' : `Try ${offer.plan} free for ${offer.days} days`}</Button>
}
