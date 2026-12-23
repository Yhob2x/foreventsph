import { Link } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, type Business } from '@/lib/supplier/api'
import { submitBusinessForReview, supplierVerificationKey } from '@/lib/supplier/verification-api'

/** What must be filled before submitting; the server checks the same three (SupplierVerificationService::submitForPublication). */
export function publishRequirements(business: Business) {
  return [
    !business.categories.some((category) => category.is_active) && { section: 'categories', label: 'Choose a category' },
    !business.service_areas.some((area) => area.is_active) && { section: 'service-areas', label: 'Choose a service area' },
    !business.facebook_url && { section: 'contact', label: 'Add your Facebook Page, so customers can message you on Messenger' },
  ].filter((item) => item !== false)
}

/**
 * Publish card (subscription audit R3): submitting for review lives where the supplier works (dashboard,
 * own profile, Verification tab), not only in the Verification tab. Shown only while the business is a draft
 * or was sent back; publishing does not need the Verified badge.
 */
export function PublishCard({ business, className = '' }: { business: Business; className?: string }) {
  const client = useQueryClient()
  const publish = useMutation({
    mutationFn: () => submitBusinessForReview(business.id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['auth', 'me'] })
      void client.invalidateQueries({ queryKey: businessKey(business.id) })
      void client.invalidateQueries({ queryKey: supplierVerificationKey(business.id) })
    },
  })
  if (business.status !== 'draft' && business.status !== 'rejected') return null

  const required = publishRequirements(business)
  return (
    <section aria-labelledby={`publish-${business.id}`} className={`rounded-lg border border-brand/40 bg-white p-5 ${className}`}>
      <h2 id={`publish-${business.id}`} className="font-semibold">{business.status === 'rejected' ? 'Submit your profile again' : 'Publish your profile'}</h2>
      <p className="mt-1 text-sm text-muted-foreground">Customers can find you after an admin approves your profile. You do not need the Verified badge.</p>
      {required.length > 0 && (
        <div className="mt-3 text-sm">
          <p>Before you submit:</p>
          <ul className="mt-1">
            {required.map((item) => (
              <li key={item.section}><Link href={`/supplier/${business.slug}?edit=${item.section}`} className="inline-flex min-h-11 items-center text-brand-strong underline">{item.label}</Link></li>
            ))}
          </ul>
        </div>
      )}
      {publish.isError && <div className="mt-3"><FormAlert error={withFieldMessage(publish.error)} /></div>}
      <Button className="mt-4 h-11" onClick={() => publish.mutate()} disabled={publish.isPending || required.length > 0}>{publish.isPending ? 'Submitting…' : 'Submit for review'}</Button>
    </section>
  )
}
