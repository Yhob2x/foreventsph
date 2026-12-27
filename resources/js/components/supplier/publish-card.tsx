import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon, CheckIcon } from 'dafyn'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { CategoriesSection, ServiceAreasSection } from '@/components/supplier/category-area-sections'
import { ContactStep } from '@/components/supplier/contact-step'
import { PhotosStep } from '@/components/supplier/photos-step'
import { ResendLink } from '@/components/supplier/resend-link'
import { SectionCard } from '@/components/supplier/section-card'
import { StepNav, type FormStep } from '@/components/supplier/step-nav'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { toApiError } from '@/lib/api'
import { toast } from '@/lib/toast'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey, type Business } from '@/lib/supplier/api'
import { MIN_PHOTOS, stepPhotos } from '@/lib/supplier/go-live'
import { getPortfolio, isPublicPhoto, pollWhileProcessing, portfolioKey } from '@/lib/supplier/portfolio-api'
import { canSubmitForReview } from '@/lib/supplier/status'
import { submitBusinessForReview } from '@/lib/supplier/verification-api'
import { listCategories, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { UnsavedContext, confirmDiscard } from '@/lib/unsaved'

/** `value` is what the Review step shows for it; `waiting` says why there is nothing for this person to do now. */
type Step = { key: string; label: string; value?: string; waiting?: string; done: boolean; body: (step: FormStep) => ReactNode }

/**
 * The way online as a form in steps: each step saves on Next, and the last one sends the profile for review. The steps
 * are what the server checks (SupplierVerificationService::submitForPublication); showing them saves failed attempts.
 */
export function PublishSteps({ business }: { business: Business }) {
  const { data: me } = useMe()
  const owner = business.role === 'owner'
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, staleTime: 300_000 })
  const places = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, staleTime: 300_000 })
  // Photos count once the server has prepared them, so the list is asked again until it has.
  const portfolio = useQuery({ queryKey: portfolioKey(business.id), queryFn: () => getPortfolio(business.id), retryOnMount: false, refetchInterval: (query) => pollWhileProcessing(query.state.data) })
  const photos = stepPhotos(portfolio.data ?? [])
  const photosDone = !business.completeness.missing.some((item) => item.key === 'photos')
  const photosReady = photos.filter(isPublicPhoto).length >= MIN_PHOTOS
  const client = useQueryClient()
  useEffect(() => {
    if (photosReady && !photosDone) void client.invalidateQueries({ queryKey: businessKey(business.id), exact: true })
  }, [business.id, client, photosDone, photosReady])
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
      key: 'email', label: 'Email', done: false,
      body: (step: FormStep) => (
        <SectionCard plain id="go-live-email" title="Verify your email address" description={`We sent a link to ${me.email}. Open it to confirm the address is yours.`}>
          <ResendLink />
          <StepNav back={step.back} onNext={step.next} />
        </SectionCard>
      ),
    }] : []),
    {
      key: 'categories', label: 'Category', value: business.categories.map((category) => category.name).join(', '), done: business.categories.some((category) => category.is_active),
      body: (step) => loaded(categories, (data) => <CategoriesSection business={business} categories={data} step={step} />),
    },
    {
      key: 'service-areas', label: 'Area', value: business.service_areas.filter((area) => !area.hidden_by_plan).map((area) => area.name).join(', '), done: business.service_areas.some((area) => area.is_active && !area.hidden_by_plan),
      body: (step) => loaded(places, (data) => <ServiceAreasSection business={business} places={data} step={step} />),
    },
    {
      key: 'contact', label: 'Contact', value: business.facebook_url?.replace(/^https?:\/\/(www\.)?/, ''), waiting: owner ? undefined : 'Only the owner can add the Facebook link', done: !!business.facebook_url,
      body: (step) => loaded(places, (data) => <ContactStep business={business} places={data} step={step} />),
    },
    {
      key: 'photos', label: 'Photos', value: photos.length > 0 ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}` : undefined,
      waiting: photos.length >= MIN_PHOTOS ? 'Your photos are being prepared. This takes a moment.' : undefined, done: photosDone,
      body: (step) => loaded(portfolio, (items) => <PhotosStep business={business} items={items} step={step} />),
    },
  ]
  const steps: Step[] = [...required, {
    key: 'review', label: 'Review', done: false,
    body: ({ back }) => <ReviewStep business={business} steps={required} back={back} onStep={setChosen} />,
  }]
  // Starts at the first step that is not done, and stays there when it gets done: only the supplier moves on.
  // The email step disappears once the address is verified.
  const [start] = useState(() => steps.find((step) => !step.done)!.key)
  const found = steps.findIndex((step) => step.key === (chosen ?? start))
  const index = found >= 0 ? found : steps.findIndex((step) => !step.done)
  const current = steps[index]
  // Next passes over finished steps, so a change from the Review step leads straight back to it.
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
          {current.body({ back: index > 0 ? () => open(steps[index - 1].key) : undefined, next: () => setChosen((steps.slice(index + 1).find((step) => !step.done) ?? steps[steps.length - 1]).key) })}
        </UnsavedContext>
      </div>
    </div>
  )
}

/** What the admin will see, in one list: change it here, or finish what is missing. */
function ReviewStep({ business, steps, back, onStep }: { business: Business; steps: Step[]; back?: () => void; onStep: (key: string) => void }) {
  const client = useQueryClient()
  const publish = useMutation({
    mutationFn: () => submitBusinessForReview(business.id),
    onSuccess: (result) => {
      toast(result.status === 'published' ? 'Your profile is online.' : 'Sent for review. We tell you when an admin has decided.')
      void client.invalidateQueries({ queryKey: ['auth', 'me'] })
      // Also refreshes everything under the business (verification, counts).
      void client.invalidateQueries({ queryKey: businessKey(business.id) })
    },
  })
  const missing = steps.filter((step) => !step.done)
  const todo = missing.filter((step) => !step.waiting)
  // Not needed to submit, but the admin and the customers look at these first.
  const extras = [
    { key: 'offerings', label: 'Add a service or package with your price', to: '/services' },
    { key: 'description', label: 'Describe your business', to: '?edit=details' },
    { key: 'logo', label: 'Add your logo', to: '?edit=logo' },
  ].filter(({ key }) => business.completeness.missing.some((item) => item.key === key))
  const owner = business.role === 'owner'

  return (
    <SectionCard plain id="go-live-review" title={missing.length === 0 ? 'Ready to submit' : 'Almost there'} description={missing.length === 0 ? 'Check your details, then send them in.' : todo.length > 0 ? `${todo.length} ${todo.length === 1 ? 'step' : 'steps'} left.` : undefined}>
      <div className="grid gap-5 text-sm">
        <ul aria-label="Your details" className="divide-y divide-border border-t border-border">
          {steps.map((step) => (
            <li key={step.key} className="flex min-h-14 items-center gap-3 py-1.5">
              <span className="w-20 shrink-0 text-muted-foreground">{step.label}</span>
              <span className={`min-w-0 flex-1 break-words ${step.done ? 'font-medium' : 'text-muted-foreground'}`}>{step.done ? step.value : step.waiting ?? 'Not done yet'}</span>
              {(step.done || !step.waiting) && (
                <button type="button" aria-label={`${step.done ? 'Change' : 'Add'} ${step.label.toLowerCase()}`} onClick={() => onStep(step.key)} className="min-h-11 shrink-0 px-2 font-semibold text-brand-strong hover:underline">{step.done ? 'Change' : 'Add'}</button>
              )}
            </li>
          ))}
        </ul>
        {todo.length === 0 && extras.length > 0 && (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">Get chosen more often (optional)</summary>
            <p className="text-muted-foreground">You can add these now, or after you submit.</p>
            <ul className="mt-1">{extras.map(({ key, label, to }) => <li key={key}><Link href={`/supplier/${business.slug}${to}`} className="inline-flex min-h-11 items-center text-brand-strong underline">{label}</Link></li>)}</ul>
          </details>
        )}
        {publish.isError && <FormAlert error={withFieldMessage(publish.error)} />}
        {!owner && <p className="text-muted-foreground">Only the owner can submit this business for review.</p>}
        <div className="flex items-center justify-between gap-3 border-t border-border pt-5">
          <Button type="button" variant="ghost" className="-ml-3 h-11 px-3" onClick={back}><ArrowLeftIcon aria-hidden="true" /> Previous</Button>
          {todo.length > 0
            ? <Button type="button" className="h-11" onClick={() => onStep(todo[0].key)}>Go to {todo[0].label.toLowerCase()}</Button>
            : owner && <Button type="button" className="h-11" onClick={() => publish.mutate()} disabled={publish.isPending || missing.length > 0}>{publish.isPending ? 'Submitting…' : 'Submit for review'}</Button>}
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
        A few short steps, saved each time you press Next. We then check your profile, and after that customers can find you.
      </p>
      <PublishSteps business={business} />
    </section>
  )
}
