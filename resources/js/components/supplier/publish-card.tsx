import { Link } from '@inertiajs/react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'dafyn'
import { useId, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { ResendLink } from '@/components/supplier/resend-link'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { toast } from '@/lib/toast'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, type Business } from '@/lib/supplier/api'
import { canSubmitForReview } from '@/lib/supplier/status'
import { submitBusinessForReview } from '@/lib/supplier/verification-api'

/**
 * Every step until the profile is online, in one list (WP-9.9), then "Submit for review". The required ones are what the
 * server checks (SupplierVerificationService::submitForPublication); listing them saves failed attempts.
 */
export function PublishSteps({ business, variant }: { business: Business; variant?: 'outline' }) {
  const client = useQueryClient()
  const { data: me } = useMe()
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
  const has = (key: string) => !business.completeness.missing.some((item) => item.key === key)
  const edit = (section: string) => `?edit=${section}`
  const required: Step[] = [
    // The server looks at the person who submits, and only the owner can.
    ...(owner && me ? [{ label: 'Verify your email address', done: me.email_verified, extra: <><p className="text-muted-foreground">We sent a link to {me.email}.</p><ResendLink /></> }] : []),
    { label: 'Choose a category', done: business.categories.some((category) => category.is_active), to: edit('categories') },
    { label: 'Choose a service area', done: business.service_areas.some((area) => area.is_active && !area.hidden_by_plan), to: edit('service-areas') },
    { label: owner ? 'Add your Facebook link, so customers can message you' : 'A Facebook link. Only the owner can add it.', done: !!business.facebook_url, to: owner ? edit('contact') : undefined },
    { label: 'Add at least 3 photos of your work', done: has('photos'), to: '/photos' },
  ]
  // Not needed to submit, but the admin and the customers look at these first.
  const recommended: Step[] = [
    { label: 'Add a service or package with your price', done: has('offerings'), to: '/services' },
    { label: 'Set the town where you are based', done: has('base_location'), to: edit('contact') },
    { label: 'Describe your business', done: has('description'), to: edit('details') },
    { label: 'Add your logo', done: has('logo'), to: edit('logo') },
  ]
  const ready = required.every((step) => step.done)

  return (
    <>
      <StepList title={`Needed: ${required.filter((step) => step.done).length} of ${required.length} done`} steps={required} slug={business.slug} />
      <StepList title="Good to have: helps you get chosen" steps={recommended} slug={business.slug} />
      {publish.isError && <div className="mb-3"><FormAlert error={withFieldMessage(publish.error)} /></div>}
      {owner
        ? <Button variant={variant} className="h-11" onClick={() => publish.mutate()} disabled={publish.isPending || !ready}>{publish.isPending ? 'Submitting…' : 'Submit for review'}</Button>
        : <p className="text-sm text-muted-foreground">Only the owner can submit this business for review.</p>}
    </>
  )
}

type Step = { label: string; done: boolean; /** Under the supplier's own profile; none when there is no page for it. */ to?: string; extra?: ReactNode }

function StepList({ title, steps, slug }: { title: string; steps: Step[]; slug: string }) {
  const id = useId()
  return (
    <div className="mb-4 text-sm">
      <p id={id} className="font-medium">{title}</p>
      <ul aria-labelledby={id} className="mt-1">
        {steps.map(({ label, done, to, extra }) => (
          <li key={label} className="flex gap-3">
            <span aria-hidden="true" className={`mt-3 flex size-5 shrink-0 items-center justify-center rounded-full border ${done ? 'border-primary bg-primary text-white' : 'border-input'}`}>
              {done && <CheckIcon className="size-3" />}
            </span>
            <div className="min-w-0 flex-1">
              {done || !to
                ? <span className={`flex min-h-11 items-center ${done ? 'text-muted-foreground' : ''}`}><span>{label}{done && <span className="sr-only">, done</span>}</span></span>
                : <Link href={`/supplier/${slug}${to}`} className="flex min-h-11 items-center text-brand-strong underline">{label}</Link>}
              {!done && extra && <div className="pb-3">{extra}</div>}
            </div>
          </li>
        ))}
      </ul>
    </div>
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
