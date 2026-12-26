import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon, CheckIcon } from 'dafyn'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { CategoriesSection, ServiceAreasSection } from '@/components/supplier/category-area-sections'
import { ContactStep } from '@/components/supplier/contact-step'
import { ResendLink } from '@/components/supplier/resend-link'
import { SectionCard } from '@/components/supplier/section-card'
import { StepNav, type FormStep } from '@/components/supplier/step-nav'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { toApiError } from '@/lib/api'
import { toast } from '@/lib/toast'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, type Business } from '@/lib/supplier/api'
import { canSubmitForReview } from '@/lib/supplier/status'
import { submitBusinessForReview } from '@/lib/supplier/verification-api'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { UnsavedContext, confirmDiscard } from '@/lib/unsaved'

/** `todo` names a required step on the Review step while it is not done. */
type Step = { key: string; label: string; todo: string; done: boolean; body: (step: FormStep) => ReactNode }

/**
 * The way online as a form in steps: each step saves on Next, and the last one sends the profile for review. The steps
 * are what the server checks (SupplierVerificationService::submitForPublication); showing them saves failed attempts.
 */
export function PublishSteps({ business }: { business: Business }) {
  const { data: me } = useMe()
  const owner = business.role === 'owner'
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, staleTime: 300_000 })
  const places = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, staleTime: 300_000 })
  const [chosen, setChosen] = useState<string | null>(null)
  const [unsaved] = useState(() => new Set<string>())
  const body = useRef<HTMLDivElement>(null)
  // Moves keyboard and screen reader users into the step they opened, not on page load.
  useEffect(() => { if (chosen) body.current?.focus() }, [chosen])

  const loaded = <T,>(query: { data?: T; error: unknown; refetch: () => unknown }, show: (data: T) => ReactNode) =>
    query.data ? show(query.data) : query.error ? <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /> : <SkeletonPanel label="Loading…" />
  const required: Step[] = [
    // The server looks at the person who submits, and only the owner can. Most sign in with Google and never see this step.
    ...(owner && me && !me.email_verified ? [{
      key: 'email', label: 'Email', todo: 'Verify your email address', done: false,
      body: (step: FormStep) => (
        <SectionCard plain id="go-live-email" title="Verify your email address" description={`We sent a link to ${me.email}. Open it to confirm the address is yours.`}>
          <ResendLink />
          <StepNav back={step.back} onNext={step.next} />
        </SectionCard>
      ),
    }] : []),
    {
      key: 'categories', label: 'Category', todo: 'Choose a category', done: business.categories.some((category) => category.is_active),
      body: (step) => loaded(categories, (data) => <CategoriesSection business={business} categories={data} step={step} />),
    },
    {
      key: 'service-areas', label: 'Area', todo: 'Choose a service area', done: business.service_areas.some((area) => area.is_active && !area.hidden_by_plan),
      body: (step) => loaded(places, (data) => <ServiceAreasSection business={business} places={data} step={step} />),
    },
    {
      key: 'contact', label: 'Contact', todo: owner ? 'Add your Facebook link' : 'A Facebook link. Only the owner can add it.', done: !!business.facebook_url,
      body: (step) => loaded(places, (data) => <ContactStep business={business} places={data} step={step} />),
    },
    {
      key: 'photos', label: 'Photos', todo: 'Add at least 3 photos of your work', done: !business.completeness.missing.some((item) => item.key === 'photos'),
      body: (step) => <PhotosStep business={business} step={step} />,
    },
  ]
  const missing = required.filter((step) => !step.done)
  const steps: Step[] = [...required, {
    key: 'review', label: 'Review', todo: '', done: false,
    body: ({ back }) => <ReviewStep business={business} missing={missing} back={back} onStep={setChosen} />,
  }]
  // Starts at the first step that is not done. The email step disappears once the address is verified.
  const found = steps.findIndex((step) => step.key === chosen)
  const index = found >= 0 ? found : steps.findIndex((step) => !step.done)
  const current = steps[index]
  const open = (key: string) => {
    if (key === current.key || (unsaved.size > 0 && !confirmDiscard())) return
    setChosen(key)
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <ol aria-label="Steps to go live" className="isolate flex">
        {steps.map((step, i) => (
          <li key={step.key} className="relative min-w-0 flex-1">
            {i > 0 && <span aria-hidden="true" className={`absolute -z-10 top-[21px] right-1/2 h-0.5 w-full ${steps[i - 1].done ? 'bg-primary' : 'bg-border'}`} />}
            <button type="button" onClick={() => open(step.key)} aria-current={i === index ? 'step' : undefined} className="group relative flex w-full flex-col items-center gap-1 rounded-md pb-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              <span className="flex size-11 items-center justify-center">
                <span aria-hidden="true" className={`flex size-9 items-center justify-center rounded-full border-2 text-sm font-semibold tabular-nums ${step.done ? 'border-primary bg-primary text-white' : i === index ? 'border-primary bg-background text-brand-strong' : 'border-input bg-background text-muted-foreground group-hover:border-primary'} ${i === index ? 'ring-4 ring-brand-subtle' : ''}`}>
                  {step.done ? <CheckIcon className="size-4" /> : i + 1}
                </span>
              </span>
              <span className={`text-xs sm:text-sm ${i === index ? 'font-semibold text-brand-strong' : 'text-muted-foreground'}`}>{step.label}{step.done && <span className="sr-only">, done</span>}</span>
            </button>
          </li>
        ))}
      </ol>
      <div key={current.key} ref={body} tabIndex={-1} role="group" aria-label={`Step ${index + 1} of ${steps.length}: ${current.label}`} className="mt-6 scroll-mt-28 border-t border-border pt-6 outline-none">
        <UnsavedContext value={unsaved}>
          {current.body({ back: index > 0 ? () => open(steps[index - 1].key) : undefined, next: () => setChosen(steps[Math.min(index + 1, steps.length - 1)].key) })}
        </UnsavedContext>
      </div>
    </div>
  )
}

/** The upload form has its own page (plan limit, captions, consent), so this step leads there. */
function PhotosStep({ business, step }: { business: Business; step: FormStep }) {
  return (
    <SectionCard plain id="go-live-photos" title="Photos of your work" description="Add at least 3. Customers choose suppliers by their photos.">
      <Button asChild variant="outline" className="mb-6 h-11"><Link href={`/supplier/${business.slug}/photos`}>Add photos</Link></Button>
      <StepNav back={step.back} onNext={step.next} />
    </SectionCard>
  )
}

function ReviewStep({ business, missing, back, onStep }: { business: Business; missing: Step[]; back?: () => void; onStep: (key: string) => void }) {
  const client = useQueryClient()
  const publish = useMutation({
    mutationFn: () => submitBusinessForReview(business.id),
    onSuccess: () => {
      toast('Sent for review. We tell you when an admin has decided.')
      void client.invalidateQueries({ queryKey: ['auth', 'me'] })
      // Also refreshes everything under the business (verification, counts).
      void client.invalidateQueries({ queryKey: businessKey(business.id) })
    },
  })
  // Not needed to submit, but the admin and the customers look at these first.
  const extras = [
    { key: 'offerings', label: 'Add a service or package with your price', to: '/services' },
    { key: 'description', label: 'Describe your business', to: '?edit=details' },
    { key: 'logo', label: 'Add your logo', to: '?edit=logo' },
  ].filter(({ key }) => business.completeness.missing.some((item) => item.key === key))
  const row = 'inline-flex min-h-11 items-center text-left text-brand-strong underline'

  return (
    <SectionCard plain id="go-live-review" title="Review and submit" description={missing.length === 0 ? 'Everything needed is done.' : 'Finish these steps first.'}>
      <div className="grid gap-5 text-sm">
        {missing.length > 0 && (
          <ul aria-label="Still needed">
            {missing.map((step) => <li key={step.key}><button type="button" onClick={() => onStep(step.key)} className={row}>{step.todo}</button></li>)}
          </ul>
        )}
        {extras.length > 0 && (
          <div>
            <p className="font-medium">Good to have: helps you get chosen</p>
            <ul>{extras.map(({ key, label, to }) => <li key={key}><Link href={`/supplier/${business.slug}${to}`} className={row}>{label}</Link></li>)}</ul>
          </div>
        )}
        {publish.isError && <FormAlert error={withFieldMessage(publish.error)} />}
        {business.role !== 'owner' && <p className="text-muted-foreground">Only the owner can submit this business for review.</p>}
        <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
          <Button type="button" variant="ghost" className="-ml-3 h-11 px-3" onClick={back}><ArrowLeftIcon aria-hidden="true" /> Previous</Button>
          {business.role === 'owner' && <Button className="h-11" onClick={() => publish.mutate()} disabled={publish.isPending || missing.length > 0}>{publish.isPending ? 'Submitting…' : 'Submit for review'}</Button>}
        </div>
      </div>
    </SectionCard>
  )
}

/** "Go live" card for the profile and the dashboard, shown only while the supplier can submit. Publishing is not the Verified badge. */
export function PublishCard({ business, level = 2 }: { business: Business; level?: 2 | 3 }) {
  if (!canSubmitForReview(business.status)) return null
  const Heading = level === 3 ? 'h3' : 'h2'
  return (
    <section aria-labelledby="publish-card" className="rounded-lg border border-border p-5">
      <Heading id="publish-card" className="font-semibold">Go live</Heading>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        {business.status === 'rejected' ? 'The last review asked for changes. Update your profile, then submit it again. ' : ''}
        An admin reviews your profile before it appears in search. This is separate from the Verified badge.
      </p>
      <PublishSteps business={business} />
    </section>
  )
}
