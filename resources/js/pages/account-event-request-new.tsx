import { Optional } from '@/components/ui/label-text'
import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CaretLeftIcon } from 'dafyn'
import { useRef, useState, type FormEvent } from 'react'
import { HelpLink } from '@/components/help/help-link'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { SETTING_LABEL } from '@/components/event-plans/plan-labels'
import { Field } from '@/components/planner/event-fields'
import { fieldErrors, manilaToday, useFocusError } from '@/components/planner/event-form'
import { SkeletonForm } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { usePageUrl } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'
import type { Me } from '@/lib/auth/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { eventPlanKeys, getPlan, getPlanRecommendations, type Plan } from '@/lib/event-plans'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount } from '@/lib/format/price'
import { createEventRequest, listMyEventRequests, myEventRequestsKey } from '@/lib/public/event-requests'
import { listCategories, listEventTypes, listLocations, publicTaxonomyKeys } from '@/lib/taxonomy/public'

const MAX_SERVICES = 5
/** Mirrors App\Enums\EventRequestStatus::LIVE. */
const LIVE = ['submitted', 'matching', 'open']
/** Stable, so it runs when the heading appears and not on every render. */
const focusOnce = (node: HTMLElement | null) => node?.focus()
const headingClass = 'text-xl font-semibold'
/** Three across the page and two on a phone, so all services fit on one screen. The box stays a real one. */
const serviceClass = 'flex min-h-12 min-w-0 cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-sm leading-tight font-semibold transition-colors duration-150 hover:bg-muted has-checked:border-brand has-checked:bg-brand-subtle has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring'

/**
 * "Ask for offers" (WP-2.5): one event request for several services. `consent` is the current wording from the server (BR-132).
 */
export function AccountEventRequestNewPage({ consent, applicationsConsent }: { consent?: string | null; /** Wording of "let other suppliers apply" (WP-8.1); without it the choice is not offered. */ applicationsConsent?: string | null }) {
  usePageTitle('Ask for offers')
  const { data: me } = useMe()
  // From an event plan (WP-6.6): its details fill the form, and the proposals show in the plan.
  const planId = usePageUrl().searchParams.get('plan')
  const plan = useQuery({ queryKey: eventPlanKeys.plan(planId ?? ''), queryFn: () => getPlan(planId!), enabled: !!me && planId !== null })

  // The services the plan still needs are ticked, so nobody has to find them again. Without an answer the list starts empty.
  const open = useQuery({ queryKey: eventPlanKeys.recommendations(planId ?? ''), queryFn: () => getPlanRecommendations(planId!), enabled: !!me && planId !== null, retry: false, staleTime: 0 })
  // Services already asked for in a live request from this plan are not ticked again.
  const sent = useQuery({ queryKey: [...myEventRequestsKey, 'plan', planId ?? '', 1], queryFn: () => listMyEventRequests(1, planId!), enabled: !!me && planId !== null, retry: false, staleTime: 0 })
  // The ticks are set once, so an older answer from the plan pages must not set them (staleTime 0 asks again on every visit).
  // Never back to true after that: a later refetch would replace the form, or the answer after sending, by the shapes.
  const refreshing = !open.isFetchedAfterMount || !sent.isFetchedAfterMount

  if (!me || (planId !== null && (plan.isPending || refreshing))) return <MeStatus title="Ask for offers" loading={<SkeletonForm label="Loading…" fields={6} />} />
  const usable = plan.data?.role === 'viewer' ? undefined : plan.data
  const asked = new Set(sent.data?.data.filter((request) => LIVE.includes(request.status)).flatMap((request) => request.categories.map((category) => category.slug)))
  const needed = usable && !open.isError && !sent.isError ? (open.data?.open_categories ?? []).filter((category) => !asked.has(category.slug)) : []
  return <NewRequest key={me.id} me={me} consent={consent} applicationsConsent={applicationsConsent} plan={usable} needed={needed} planFailed={plan.isError} />
}

/** What the plan says that helps a supplier answer; the person reads and changes it before sending. */
const planNotes = (plan: Plan) => [plan.theme && `Theme: ${plan.theme}`, plan.style && `Style: ${plan.style}`, plan.setting && `Setting: ${SETTING_LABEL[plan.setting]}`].filter(Boolean).join('\n')

function NewRequest({ me, consent, applicationsConsent, plan, needed, planFailed }: { me: Me; consent?: string | null; applicationsConsent?: string | null; plan?: Plan; /** Services the plan has no supplier for and has not asked for yet. */ needed: { slug: string; name: string }[]; planFailed: boolean }) {
  const client = useQueryClient()
  const isCustomer = me.roles.includes('customer')
  const categories = useQuery({ queryKey: publicTaxonomyKeys.categories, queryFn: listCategories, enabled: isCustomer })
  const eventTypes = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes, enabled: isCustomer })
  const locations = useQuery({ queryKey: publicTaxonomyKeys.locations, queryFn: listLocations, enabled: isCustomer })
  const [services, setServices] = useState<string[]>(() => needed.slice(0, MAX_SERVICES).map((service) => service.slug))
  const [dirty, setDirty] = useState(false)
  const create = useMutation({
    mutationFn: createEventRequest,
    onSuccess: () => void client.invalidateQueries({ queryKey: myEventRequestsKey }),
  })

  useLeaveWarning(dirty && !create.isPending && !create.isSuccess)
  const form = useRef<HTMLFormElement>(null)
  useFocusError(form, create.error)
  const errors = fieldErrors(create.error ? toApiError(create.error) : null)
  const servicesError = Object.entries(errors).find(([key]) => key.startsWith('categories'))?.[1]
  // What has no box of its own to stand under is said above the button.
  const shownInField = !!servicesError || ['event_type', 'event_date', 'event_time', 'location', 'guest_count', 'budget_total', 'notes'].some((key) => errors[key])

  const back = plan ? { href: `/account/plans/${plan.id}/proposals`, label: 'Back to your plan' } : { href: '/account/event-requests', label: 'Event requests' }
  const wrap = (content: React.ReactNode, sent = false) => (
    <section className="mx-auto w-full max-w-2xl px-4 py-4 sm:py-8">
      {!sent && <Link href={back.href} className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:underline"><CaretLeftIcon aria-hidden="true" className="size-4" />{back.label}</Link>}
      {content}
    </section>
  )

  if (!isCustomer) {
    return wrap(<>
      <h1 className="text-3xl font-semibold tracking-tight">Ask for offers</h1>
      <CustomerAccessNote me={me} returnTo="/account/event-requests/new" />
    </>)
  }

  if (create.isSuccess) {
    return wrap(<div className="rounded-lg border border-border bg-muted/40 p-6">
      {/* The form is gone, so focus moves here; that also reads it out. */}
      <h1 ref={focusOnce} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">Request received</h1>
      <p className="mt-2 text-muted-foreground">We're sharing your event details with matching suppliers. They don't see your name, phone or email.</p>
      <h2 className="mt-6 font-semibold">What happens next</h2>
      <ol className="mt-2 grid list-decimal gap-1.5 pl-5 text-sm">
        <li>Suppliers that fit answer with a price and what is included.</li>
        <li>{plan ? 'Their proposals show in your plan' : 'Their proposals show in Event requests'} and on the bell at the top. We also email you when a new one arrives.</li>
        <li>Compare them and ask questions. A supplier gets your contact details only when you accept or share them.</li>
      </ol>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild className="h-11 px-6">{plan ? <Link href={back.href}>Back to your plan</Link> : <Link href={back.href}>View your requests</Link>}</Button>
        <Button asChild variant="outline" className="h-11 px-6"><Link href="/?view=suppliers">Explore suppliers</Link></Button>
      </div>
    </div>, true)
  }

  const towns = (locations.data ?? []).filter((item) => item.type === 'city' || item.type === 'municipality')
  const lists = [categories, eventTypes, locations]
  const failed = lists.filter((query) => query.isError && !query.data)
  // The form waits for all of them: sent earlier, the browser refuses the empty lists although a plan has filled them in.
  const loading = lists.some((query) => query.isPending)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (create.isPending || loading || services.length === 0) return
    const data = new FormData(event.currentTarget)
    const value = (key: string) => String(data.get(key) ?? '').trim()
    const budget = cleanAmount(value('budget_total'))
    create.mutate({
      categories: services,
      event_type: value('event_type'),
      event_date: value('event_date'),
      ...(value('event_time') ? { event_time: value('event_time') } : {}),
      location: value('location'),
      guest_count: Number(value('guest_count')),
      ...(budget ? { budget_total: Number(budget) } : {}),
      ...(value('notes') ? { notes: value('notes') } : {}),
      consent: true,
      ...(data.get('open_to_applications') ? { open_to_applications: true as const } : {}),
      ...(plan ? { plan: plan.id } : {}),
    })
  }

  return wrap(<>
    <h1 className="text-3xl font-semibold tracking-tight">Ask for offers</h1>
    <p className="mt-2 text-muted-foreground">Tell us about your event and the services you need. We share the event details, not your name, phone or email, with a few matching suppliers per service.</p>
    <HelpLink to="message-or-offers">Send a message or ask for offers?</HelpLink>
    {plan && <p className="mt-2 text-sm">Filled in from your plan “{plan.title}”. Suppliers do not see the plan itself.</p>}
    {planFailed && <p role="alert" className="mt-2 text-sm">Your plan could not be loaded, so this request will not be linked to it.</p>}
    {failed.length > 0 ? (
      <div className="mt-8"><FormAlert error={toApiError(failed[0].error)} onRetry={() => failed.forEach((query) => void query.refetch())} /></div>
    ) : !consent ? (
      <p role="alert" className="mt-8 text-destructive">Event requests are temporarily unavailable. Please try again later.</p>
    ) : (
      <form ref={form} onSubmit={submit} onChange={() => setDirty(true)} aria-busy={loading} className="mt-8">
        <fieldset disabled={loading} className="grid min-w-0 gap-10">
        <fieldset className="min-w-0">
          <legend className={headingClass}>What do you need? *</legend>
          <p role="status" className="mt-1 text-sm text-muted-foreground">{services.length === 0 ? `Choose up to ${MAX_SERVICES} services.` : `${services.length} of ${MAX_SERVICES} chosen.${services.length === MAX_SERVICES ? ' Untick one to choose another.' : ''}`}</p>
          {needed.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{needed.length > MAX_SERVICES ? `Your plan still needs ${needed.length} services. The first ${MAX_SERVICES} are ticked; send another request for the rest.` : 'The services your plan still needs are ticked.'}</p>}
          {categories.isPending && <p role="status" className="sr-only">Loading services…</p>}
          {/* Above the boxes: on a phone the list is longer than the screen. */}
          {servicesError && <p id="services-error" className="mt-2 field-error">{servicesError}</p>}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {categories.isPending && Array.from({ length: 12 }, (_, i) => <div key={i} aria-hidden="true" className="skeleton h-12 rounded-lg" />)}
            {(categories.data ?? []).map((category, i) => {
              const checked = services.includes(category.slug)
              return (
                <label key={category.slug} className={serviceClass}>
                  <input
                    type="checkbox"
                    // The browser points at the first box when none is ticked, as it does for the fields below.
                    ref={(box) => box?.setCustomValidity(i === 0 && services.length === 0 ? 'Choose at least one service.' : '')}
                    checked={checked}
                    disabled={!checked && services.length >= MAX_SERVICES}
                    aria-invalid={(i === 0 && !!servicesError) || undefined}
                    aria-describedby={servicesError ? 'services-error' : undefined}
                    onChange={() => setServices(checked ? services.filter((slug) => slug !== category.slug) : [...services, category.slug])}
                    className="scroll-mt-24 outline-none"
                  />
                  <span className="min-w-0 break-words">{category.name}</span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <section aria-labelledby="event-heading">
          <h2 id="event-heading" className={headingClass}>Your event</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <Field id="request-event_type" label="Event type *" error={errors.event_type}>{(props) => (
              <select {...props} name="event_type" key={`type-${eventTypes.data?.length}`} required defaultValue={plan?.event_type.slug ?? ''}>
                <option value="" disabled>{eventTypes.isPending ? 'Loading…' : 'Select event type'}</option>
                {(eventTypes.data ?? []).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            )}</Field>
            <Field id="request-location" label="Town or city *" error={errors.location}>{(props) => (
              <select {...props} name="location" key={`town-${towns.length}`} required defaultValue={plan?.location?.slug ?? ''}>
                <option value="" disabled>{locations.isPending ? 'Loading…' : 'Select town or city'}</option>
                {towns.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            )}</Field>
            <Field id="request-event_date" label="Event date *" error={errors.event_date}>{(props) => <input {...props} name="event_date" type="date" required min={manilaToday()} defaultValue={plan?.event_date ?? undefined} />}</Field>
            <Field id="request-event_time" label="Start time (optional)" error={errors.event_time}>{(props) => <input {...props} name="event_time" type="time" defaultValue={plan?.event_time ?? undefined} />}</Field>
            <Field id="request-guest_count" label="Guests *" hint="Your best guess is fine." error={errors.guest_count}>{(props) => <input {...props} name="guest_count" type="number" inputMode="numeric" required min="1" max="65535" defaultValue={plan?.guest_count ?? undefined} />}</Field>
            <Field id="request-budget_total" label="Total budget in PHP (optional)" hint="Helps suppliers offer what you can afford." error={errors.budget_total}>{(props) => <input {...props} name="budget_total" type="text" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} maxLength={20} placeholder="For example 250,000" defaultValue={plan?.budget_total?.replace(/\.00$/, '')} />}</Field>
          </div>
          <div className="mt-5">
            <Field id="request-notes" label="Notes (optional)" hint="Matched suppliers see these notes. Don't add your name, phone or email here." error={errors.notes}>{(props) => <textarea {...props} name="notes" defaultValue={plan && planNotes(plan)} maxLength={2000} rows={4} placeholder="Venue, timing or anything else that helps…" />}</Field>
          </div>
        </section>

        <section aria-labelledby="send-heading" className="grid gap-4">
          <h2 id="send-heading" className={headingClass}>Before you send</h2>
          <label className="flex items-start gap-3 text-sm text-muted-foreground">
            <input name="consent" type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-primary" />
            <span>{consent}</span>
          </label>
          {applicationsConsent && (
            <label className="flex items-start gap-3 rounded-lg border border-border p-4 text-sm text-muted-foreground">
              <input name="open_to_applications" type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" />
              <span><span className="block font-semibold text-foreground">Get more offers <Optional /></span>{applicationsConsent}</span>
            </label>
          )}
          {create.isError && !shownInField && <FormAlert error={withFieldMessage(create.error)} />}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            <Button asChild variant="outline" className="h-11 px-5"><Link href={back.href}>Cancel</Link></Button>
            <Button type="submit" className="h-11 px-6" disabled={create.isPending || loading}>{create.isPending ? 'Sending…' : loading ? 'Loading…' : 'Send request'}</Button>
          </div>
        </section>
        </fieldset>
      </form>
    )}
  </>)
}

export default AccountEventRequestNewPage
