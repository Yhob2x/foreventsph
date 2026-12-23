import { useMutation, useQuery } from '@tanstack/react-query'
import { CheckIcon, GemIcon } from 'dafyn'
import { useEffect, useId, useRef } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { formatDate, getTemplates, promoKeys, recordPromoEvent, type PromoStudio, type PromoTemplate } from '@/lib/supplier/promo-api'
import { cn } from '@/lib/utils'

export function TierBadge({ tier, className }: { tier: PromoTemplate['tier']; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', tier === 'premium' ? 'bg-foreground text-white' : 'border border-border bg-white', className)}>
      {tier === 'premium' && <GemIcon aria-hidden="true" className="size-3.5" />}
      {tier === 'premium' ? 'Pro' : 'Free'}
    </span>
  )
}

/** Records the interest. Without a checkout (none before Phase 4) it says so instead of asking for money. */
export function UpgradeAction({ businessId, templateId, checkoutUrl, about, variant }: {
  businessId: string; templateId: string; checkoutUrl: string | null
  /** Tells several of these buttons on one page apart for screen readers. */ about?: string
  variant?: 'default' | 'outline'
}) {
  const note = useRef<HTMLParagraphElement>(null)
  const ask = useMutation({
    // A saved design can outlive its template's place in the library (404); the notice then opens the studio only.
    mutationFn: () => recordPromoEvent(businessId, templateId, 'upgrade').then(() => true, (error) => {
      if (toApiError(error).status === 404) return false
      throw error
    }),
    onSettled: () => { if (checkoutUrl) window.location.assign(checkoutUrl) },
  })
  const noted = ask.isSuccess && !checkoutUrl
  // The button is gone then, so keyboard and screen reader users continue at the answer.
  useEffect(() => { if (noted) note.current?.focus() }, [noted])
  const label = checkoutUrl ? 'See plans' : 'I want Pro templates'

  return (
    <div className="grid grid-cols-1 justify-items-start gap-2">
      {!noted && (
        <Button type="button" size="lg" variant={variant} className="h-auto min-h-11 max-w-full py-2 whitespace-normal" disabled={ask.isPending} aria-label={about ? `${label}: ${about}` : undefined} onClick={() => ask.mutate()}>
          {label}
        </Button>
      )}
      <p ref={note} tabIndex={-1} role="status" className="text-sm outline-none empty:hidden">
        {noted ? `Pro templates are not open yet. When your Pro or Premium plan starts, a notification brings you back to ${ask.data ? 'this template' : 'Promo Studio'}.` : ''}
      </p>
      {ask.isError && !checkoutUrl && <FormAlert error={toApiError(ask.error)} />}
    </div>
  )
}

/** Why a Pro template (tier key 'premium', included with Pro and Premium) cannot be used yet, and what it really adds: counted from the library, never invented. */
export function PremiumPanel({ businessId, templateId, access }: { businessId: string; templateId: string; access: PromoStudio['access'] }) {
  const heading = useId()
  const templates = useQuery({ queryKey: promoKeys.templates(businessId), queryFn: () => getTemplates(businessId) })
  const premium = (templates.data ?? []).filter((template) => template.tier === 'premium')
  const forTrades = premium.filter((template) => template.categories.length > 0).length
  const multiPhoto = premium.filter((template) => template.editable.photos > 1).length
  const benefits = [
    premium.length > 0 && `${premium.length} Pro ${premium.length === 1 ? 'template' : 'templates'} in the library today`,
    forTrades > 0 && `Layouts made for certain trades (${forTrades})`,
    multiPhoto > 0 && `Layouts with several photos (${multiPhoto})`,
    'Downloads in full size, without the watermark',
    'Your saved designs stay, even if the plan ends',
  ].filter((line) => line !== false)

  return (
    <section aria-labelledby={heading} className="rounded-lg border border-border bg-muted p-5">
      <GemIcon aria-hidden="true" className="size-7 text-brand" />
      <h3 id={heading} className="mt-3 text-lg font-semibold">This Pro template is included with Pro and Premium</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {access.ended_at ? `Your paid plan ended on ${formatDate(access.ended_at)}.` : `Your ${access.plan.name} plan does not include it.`} You can look at it with your own details. The preview has a watermark.
      </p>
      <ul className="mt-4 mb-5 grid gap-2 text-sm">
        {benefits.map((line) => (
          <li key={line} className="flex gap-2"><CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" /> {line}</li>
        ))}
      </ul>
      <UpgradeAction businessId={businessId} templateId={templateId} checkoutUrl={access.checkout_url} />
    </section>
  )
}
