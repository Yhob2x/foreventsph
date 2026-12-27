import { Link } from '@inertiajs/react'
import { WarningIcon } from 'dafyn'
import { ResumeButton } from '@/components/supplier/business-controls'
import type { Business } from '@/lib/supplier/api'

const TEXT: Record<string, { title: string; text: string }> = {
  suspended: { title: 'Your business is suspended', text: 'Customers cannot see it, and nothing on it can be changed for now. Your photos and details are kept.' },
  unpublished: { title: 'Your profile is offline', text: 'Customers cannot see it. You can keep editing, but only an admin can publish it again.' },
}

/** The owner's own pause: news, not a warning. */
function PausedBanner({ business }: { business: Business }) {
  return (
    <section aria-labelledby="offline-heading" className="border-b border-border bg-muted px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1536px] text-sm">
        <h2 id="offline-heading" className="text-base font-semibold">Your profile is paused</h2>
        <p className="mt-1">Customers cannot find it. {business.role === 'owner' ? 'You can keep editing, and put it back at any time.' : 'You can keep editing. Only the owner can put it back online.'}</p>
        {business.role === 'owner' && <ResumeButton business={business} />}
      </div>
    </section>
  )
}

/** Says at the top of every tab that foreventsPh took the business offline, why, and what the supplier can do. */
export function OfflineBanner({ business, onDashboard }: { business: Business; onDashboard: boolean }) {
  if (business.paused) return <PausedBanner business={business} />
  const message = TEXT[business.status]
  const decision = business.decisions.find((item) => item.type === `business_${business.status}`)
  // The dashboard already starts with the decision, its reason and "Ask for a review".
  if (!message || (decision && onDashboard)) return null
  const link = 'inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-4'
  return (
    <section aria-labelledby="offline-heading" className="border-b border-destructive/30 bg-destructive/5 px-4 py-4 sm:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1536px] items-start gap-3">
        <WarningIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
        <div className="min-w-0 text-sm">
          <h2 id="offline-heading" className="text-base font-semibold text-destructive">{message.title}</h2>
          <p className="mt-1">{message.text}</p>
          {decision && <p className="mt-1 break-words whitespace-pre-line"><span className="font-semibold">Reason:</span> {decision.reason}</p>}
          {decision
            ? <Link href={`/supplier/${business.slug}/dashboard`} className={link}>{decision.can_ask_review ? 'Ask for a review' : 'Open the decision'}</Link>
            : <Link href="/contact" className={link}>How to contact foreventsPh</Link>}
        </div>
      </div>
    </section>
  )
}
