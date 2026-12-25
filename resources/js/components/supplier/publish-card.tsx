import { Link } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { toast } from '@/lib/toast'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, type Business } from '@/lib/supplier/api'
import { canSubmitForReview } from '@/lib/supplier/status'
import { submitBusinessForReview } from '@/lib/supplier/verification-api'

/**
 * What is still missing for publication, then "Submit for review". The server checks the same three
 * (SupplierVerificationService::submitForPublication); listing them saves failed attempts.
 */
export function PublishSteps({ business, variant }: { business: Business; variant?: 'outline' }) {
  const client = useQueryClient()
  const owner = business.role === 'owner'
  const publish = useMutation({
    mutationFn: () => submitBusinessForReview(business.id),
    onSuccess: () => {
      toast('Sent for review. We tell you when an admin has decided.')
      void client.invalidateQueries({ queryKey: ['auth', 'me'] })
      // Also refreshes everything under the business (verification, counts).
      void client.invalidateQueries({ queryKey: businessKey(business.id) })
    },
  })
  const required = [
    !business.categories.some((category) => category.is_active) && { section: 'categories', label: 'Choose a category' },
    !business.service_areas.some((area) => area.is_active && !area.hidden_by_plan) && { section: 'service-areas', label: 'Choose a service area' },
    !business.facebook_url && { section: 'contact', label: owner ? 'Add your Facebook Page, so customers can message you' : 'A Facebook Page. Only the owner can add it.', ownerOnly: true },
  ].filter((item) => item !== false)

  return (
    <>
      {required.length > 0 && (
        <div className="mb-4 text-sm">
          <p>{owner ? 'Before you submit:' : 'Still needed before it can be submitted:'}</p>
          <ul className="mt-1">
            {required.map((item) => (
              <li key={item.section} className="flex">
                {!owner && 'ownerOnly' in item
                  ? <span className="flex min-h-11 items-center">{item.label}</span>
                  : <Link href={`/supplier/${business.slug}?edit=${item.section}`} className="flex min-h-11 items-center text-brand-strong underline">{item.label}</Link>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {publish.isError && <div className="mb-3"><FormAlert error={withFieldMessage(publish.error)} /></div>}
      {owner
        ? <Button variant={variant} className="h-11" onClick={() => publish.mutate()} disabled={publish.isPending || required.length > 0}>{publish.isPending ? 'Submitting…' : 'Submit for review'}</Button>
        : <p className="text-sm text-muted-foreground">Only the owner can submit this business for review.</p>}
    </>
  )
}

/** "Go live" card for the profile and the dashboard, shown only while the supplier can submit. Publishing is not the Verified badge. */
export function PublishCard({ business, level = 2, variant }: { business: Business; level?: 2 | 3; variant?: 'outline' }) {
  if (!canSubmitForReview(business.status)) return null
  const Heading = level === 3 ? 'h3' : 'h2'
  return (
    <section aria-labelledby="publish-card" className="rounded-lg border border-border p-5">
      <Heading id="publish-card" className="font-semibold">Go live</Heading>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        {business.status === 'rejected' ? 'The last review asked for changes. Update your profile, then submit it again. ' : ''}
        An admin reviews your profile before it appears in search. This is separate from the Verified badge.
      </p>
      <PublishSteps business={business} variant={variant} />
    </section>
  )
}
