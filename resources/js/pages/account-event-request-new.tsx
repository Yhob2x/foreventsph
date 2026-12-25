import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { MeStatus } from '@/components/auth/me-status'
import { CustomerAccessNote } from '@/components/customer-access-note'
import { SETTING_LABEL } from '@/components/event-plans/plan-labels'
import { manilaToday } from '@/components/planner/event-form'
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
const fieldClass = 'mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal outline-none sm:text-sm focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30'
const labelClass = 'block text-sm font-medium'

/**
 * "Plan an event" (WP-2.5): one request for several services. In Phase 2 no supplier sees it;
 * admins may follow up by hand (PRD Q-03). `consent` is the current wording from the server (BR-132).
 */
export function AccountEventRequestNewPage({ consent, applicationsConsent }: { consent?: string | null; /** Wording of "let other suppliers apply" (WP-8.1); without it the choice is not offered. */ applicationsConsent?: string | null }) {
  usePageTitle('Plan an event')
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

  if (!me || (planId !== null && (plan.isPending || refreshing))) return <MeStatus title="Plan an event" loading={<SkeletonForm label="Loading…" fields={6} />} />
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

  const wrap = (content: React.ReactNode) => <section className="mx-auto w-full max-w-2xl px-4 py-10 sm:py-16">{content}</section>

  if (!isCustomer) {
    return wrap(<>
      <h1 className="text-3xl font-semibold tracking-tight">Plan an event</h1>
      <CustomerAccessNote me={me} returnTo="/account/event-requests/new" />
    </>)
  }

  if (create.isSuccess) {
    return wrap(<div role="status" className="rounded-lg border border-border bg-muted/40 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Request received</h1>
      <p className="mt-2 text-muted-foreground">We're sharing your event details with matching suppliers. They don't see your name, phone or email.</p>
      <p className="mt-2 text-sm text-muted-foreground">{plan ? 'Proposals show in your plan' : 'Proposals show in your account'} and on the bell at the top. We do not send emails yet, so come back here to read them.</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild className="h-11 px-6">{plan ? <Link href={`/account/plans/${plan.id}/proposals`}>Back to your plan</Link> : <Link href="/account/event-requests">View your requests</Link>}</Button>
        <Button asChild variant="outline" className="h-11 px-6"><Link href="/?view=suppliers">Explore suppliers</Link></Button>
      </div>
    </div>)
  }

  const towns = (locations.data ?? []).filter((item) => item.type === 'city' || item.type === 'municipality')
  const failed = [categories, eventTypes, locations].find((query) => query.isError && !query.data)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (create.isPending || services.length === 0) return
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const budget = cleanAmount(value('budget_total'))
    create.mutate({
      categories: services,
      event_type: value('event_type'),
      event_date: value('event_date'),
      location: value('location'),
      guest_count: Number(value('guest_count')),
      ...(budget ? { budget_total: Number(budget) } : {}),
      ...(value('notes') ? { notes: value('notes') } : {}),
      consent: true,
      ...(form.get('open_to_applications') ? { open_to_applications: true as const } : {}),
      ...(plan ? { plan: plan.id } : {}),
    })
  }

  return wrap(<>
    <h1 className="text-3xl font-semibold tracking-tight">Plan an event</h1>
    <p className="mt-2 text-muted-foreground">Tell us about your event and the services you need. We share the event details, not your name, phone or email, with a few matching suppliers per service.</p>
    {plan && <p className="mt-2 text-sm">Filled in from your plan “{plan.title}”. Suppliers do not see the plan itself.</p>}
    {planFailed && <p role="alert" className="mt-2 text-sm">Your plan could not be loaded, so this request will not be linked to it.</p>}
    {failed ? (
      <div className="mt-8"><FormAlert error={toApiError(failed.error)} onRetry={() => void failed.refetch()} /></div>
    ) : !consent ? (
      <p role="alert" className="mt-8 text-destructive">Event requests are temporarily unavailable. Please try again later.</p>
    ) : (
      <form onSubmit={submit} onChange={() => setDirty(true)} className="mt-8 grid gap-5">
        <fieldset>
          <legend className={labelClass}>Services you need * <span className="font-normal text-muted-foreground">(up to {MAX_SERVICES})</span></legend>
          {needed.length > 0 && <p className="mt-1 text-sm text-muted-foreground">{needed.length > MAX_SERVICES ? `Your plan still needs ${needed.length} services. The first ${MAX_SERVICES} are ticked; send another request for the rest.` : 'The services your plan still needs are ticked.'}</p>}
          {categories.isPending && <p role="status" className="sr-only">Loading services…</p>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {categories.isPending && Array.from({ length: 10 }, (_, i) => <div key={i} aria-hidden="true" className="skeleton h-11 rounded-md" />)}
            {(categories.data ?? []).map((category) => {
              const checked = services.includes(category.slug)
              return (
                <label key={category.slug} className="flex min-h-11 items-center gap-3 rounded-md border border-border px-3 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && services.length >= MAX_SERVICES}
                    onChange={() => setServices(checked ? services.filter((slug) => slug !== category.slug) : [...services, category.slug])}
                    className="size-4 accent-primary"
                  />
                  {category.name}
                </label>
              )
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>Event type *
            <select name="event_type" key={`type-${eventTypes.data?.length}`} required defaultValue={plan?.event_type.slug ?? ''} className={fieldClass}>
              <option value="" disabled>{eventTypes.isPending ? 'Loading…' : 'Select event type'}</option>
              {(eventTypes.data ?? []).map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>Event date *
            <input name="event_date" type="date" required min={manilaToday()} defaultValue={plan?.event_date ?? undefined} className={fieldClass} />
          </label>
          <label className={labelClass}>Town or city *
            <select name="location" key={`town-${towns.length}`} required defaultValue={plan?.location?.slug ?? ''} className={fieldClass}>
              <option value="" disabled>{locations.isPending ? 'Loading…' : 'Select town or city'}</option>
              {towns.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </label>
          <label className={labelClass}>Guests *
            <input name="guest_count" type="number" required min="1" max="65535" defaultValue={plan?.guest_count ?? undefined} className={fieldClass} />
          </label>
          <label className={labelClass}>Total budget in PHP (optional)
            <input name="budget_total" type="text" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} maxLength={20} placeholder="For example 250,000" defaultValue={plan?.budget_total?.replace(/\.00$/, '')} className={fieldClass} />
          </label>
        </div>
        <label className={labelClass}>Notes (optional)
          <textarea name="notes" defaultValue={plan && planNotes(plan)} maxLength={2000} rows={4} className={fieldClass} placeholder="Venue, timing or anything else that helps…" aria-describedby="notes-hint" />
        </label>
        <p id="notes-hint" className="-mt-2 text-xs text-muted-foreground">Matched suppliers see these notes. Don't add your name, phone or email here.</p>
        <label className="flex items-start gap-3 text-sm text-muted-foreground">
          <input name="consent" type="checkbox" required className="mt-1 size-4 accent-primary" />
          <span>{consent}</span>
        </label>
        {applicationsConsent && (
          <label className="flex items-start gap-3 rounded-lg border border-border p-4 text-sm text-muted-foreground">
            <input name="open_to_applications" type="checkbox" className="mt-1 size-4 accent-primary" />
            <span><span className="block font-semibold text-foreground">Get more offers (optional)</span>{applicationsConsent}</span>
          </label>
        )}
        {create.isError && <FormAlert error={withFieldMessage(create.error)} />}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
          {services.length === 0 && <p id="send-hint" className="mr-auto text-sm text-muted-foreground">Choose at least one service above to send.</p>}
          <Button asChild variant="outline" className="h-11 px-5"><Link href={plan ? `/account/plans/${plan.id}/proposals` : '/account/event-requests'}>Cancel</Link></Button>
          <Button type="submit" className="h-11 px-6" aria-describedby={services.length === 0 ? 'send-hint' : undefined} disabled={create.isPending || services.length === 0}>{create.isPending ? 'Sending…' : 'Send request'}</Button>
        </div>
      </form>
    )}
  </>)
}

export default AccountEventRequestNewPage
