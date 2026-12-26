import { Link } from '@inertiajs/react'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, ChevronRightIcon, GemIcon } from 'dafyn'
import { FormAlert } from '@/components/auth/form-alert'
import { TrialButton } from '@/components/supplier/trial-button'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useBusiness } from '@/hooks/use-business'
import { useStartTrial } from '@/hooks/use-start-trial'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { annualOffer, manilaDate, pesoExact, planDifferences, type Billing, type PlanOffer } from '@/lib/supplier/billing'
import { getSupplierStats } from '@/lib/supplier/stats-api'

/** Made-up work and prices, marked "Sample": what a quotation of this business would look like. */
const SAMPLE = [['Full-day coverage', '₱18,000'], ['Extra hour × 2', '₱3,000']]

/**
 * What the paid plan adds, shown with the supplier's own photo, logo and numbers (WP-4.8). A part they have nothing for
 * is left out. Every line comes from the plan, so it never promises what the plan does not give.
 */
export function ProWindow({ business, billing, plan, onClose }: { business: { id: string; slug: string; name: string }; billing: Billing; plan: PlanOffer; onClose: () => void }) {
  const details = useBusiness(business.id).data
  // The same answer as "Performance" on the dashboard.
  const stats = useQuery({ queryKey: ['supplier', 'businesses', business.id, 'stats', 30], queryFn: () => getSupplierStats(business.id, 30) }).data
  const trial = useStartTrial(business.id)
  const started = trial.data
  const numbers = stats ? [{ label: 'profile views', value: stats.current.profile_views }, { label: 'inquiries', value: stats.current.inquiries.total }].filter(({ value }) => value > 0) : []
  const cover = details?.cover?.url
  const logo = details?.logo?.url
  const year = annualOffer(plan)
  const planUrl = `/supplier/${business.slug}/plan`

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl md:flex-row [&_[data-slot=dialog-close]]:bg-background/90">
        <div className="relative flex shrink-0 flex-col justify-center gap-3 overflow-hidden bg-brand-subtle p-4 md:w-[45%] md:p-6">
          {cover && <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />}
          <div className="relative flex w-fit max-w-[85%] items-center gap-2 rounded-md bg-background p-2 pr-3 shadow-sm">
            {logo && <img src={logo} alt="" className="size-9 rounded object-cover" />}
            <span className="min-w-0 truncate font-semibold">{business.name}</span>
          </div>
          {/* On a phone the picture is a short band, so only the name and the numbers stay. */}
          <div className="relative hidden rounded-md bg-background p-4 shadow-sm md:block">
            <p className="flex items-baseline justify-between gap-3"><span className="font-semibold">Quotation</span><span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">Sample</span></p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">Prepared by {business.name}</p>
            <dl className="mt-3 grid gap-1 text-sm">
              {SAMPLE.map(([what, price]) => <div key={what} className="flex justify-between gap-3"><dt>{what}</dt><dd className="tabular-nums">{price}</dd></div>)}
              <div className="mt-1 flex justify-between gap-3 border-t border-border pt-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">₱21,000</dd></div>
            </dl>
          </div>
          {numbers.length > 0 && (
            <p className="relative w-fit rounded-md bg-background px-3 py-2 text-sm shadow-sm">
              <span className="text-muted-foreground">Your last 30 days: </span>
              {numbers.map(({ label, value }, i) => <span key={label}>{i > 0 && ', '}<span className="font-semibold tabular-nums">{value.toLocaleString('en-PH')}</span> {value === 1 ? label.replace(/ies$/, 'y').replace(/s$/, '') : label}</span>)}
            </p>
          )}
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto p-5 md:p-7">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-strong"><GemIcon aria-hidden="true" className="size-4" /> {plan.name}</p>
            {started ? (
              <>
                <DialogTitle className="mt-2 text-2xl">{plan.name} is on until {manilaDate(started.current_period_end!)}</DialogTitle>
                <DialogDescription className="mt-2">It ends by itself and you pay nothing. Find Saved replies in your inquiries, and Quotations under Services and packages.</DialogDescription>
              </>
            ) : (
              <>
                <DialogTitle className="mt-2 text-2xl leading-tight">Introducing foreventsPh {plan.name}</DialogTitle>
                <DialogDescription className="mt-1 text-base">Save time on every inquiry.</DialogDescription>
                <ul aria-label={`What ${plan.name} adds`} className="mt-5 grid gap-2">
                  {planDifferences(plan, billing.plans.find((item) => item.is_current)).map((line) => (
                    <li key={line} className="flex gap-2 text-sm"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" /> {line}</li>
                  ))}
                </ul>
                <Link href={planUrl} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand-strong underline">Compare Free and {plan.name}<ChevronRightIcon aria-hidden="true" className="size-4" /></Link>
              </>
            )}
            {trial.isError && <div className="mt-3"><FormAlert error={withFieldMessage(trial.error)} /></div>}
          </div>
          <div className="grid gap-2 border-t border-border p-4 md:px-7">
            {started ? <Button type="button" size="lg" onClick={onClose}>Done</Button>
              : billing.trial_offer ? (
                <>
                  <TrialButton offer={billing.trial_offer} trial={trial} />
                  <p className="text-center text-xs text-muted-foreground">Then {year && `${year.price} a year (${year.saving}, about ${year.perDay} a day) or `}{pesoExact(plan.price_monthly)} a month if you choose to pay. No card.</p>
                </>
              ) : <Button asChild size="lg"><Link href={planUrl}>See plans</Link></Button>}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
