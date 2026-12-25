import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { CheckCircleIcon, GlobeIcon, ImagesIcon, LinkIcon, LockIcon, MapPinIcon, StoreFrontIcon, WalletIcon, WarningIcon, type DafynIcon } from 'dafyn'
import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { EventIcon } from '@/components/event-plans/plan-cover'
import { PlanContentView } from '@/components/event-plans/plan-content-view'
import { Field } from '@/components/planner/event-fields'
import { fieldErrors, labelClass } from '@/components/planner/event-form'
import { planTime, PUBLICATION_LABEL } from '@/components/planner/plan-text'
import { TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { IconTile } from '@/components/planner/visuals'
import { FadeImage } from '@/components/public/fade-image'
import { SkeletonPanel } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { eventPlanKeys, getPlanPublication, previewPlan, publishPlan, unpublishPlan, type Plan, type PlanPreview, type PlanPublication, type PublishChoices } from '@/lib/event-plans'
import { copyToClipboard } from '@/lib/public/share'

const STATE_ICON: Record<PlanPublication['state'], DafynIcon> = { private: LockIcon, unlisted: LinkIcon, public: GlobeIcon, hidden: WarningIcon }
const tileClass = 'flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border p-4 text-sm has-checked:border-brand has-checked:bg-brand-subtle has-focus-visible:ring-2 has-focus-visible:ring-ring'

function State({ state }: { state: PlanPublication }) {
  const [copied, setCopied] = useState('')
  const url = state.slug ? `${window.location.origin}/event-plans/${state.slug}` : null
  const review = state.review
  const StateIcon = STATE_ICON[state.state]
  return (
    <section aria-label="Sharing now" className="mt-6 rounded-lg border border-border p-4 sm:p-6">
      <p className="flex items-center gap-3 text-lg font-semibold"><IconTile><StateIcon /></IconTile>{PUBLICATION_LABEL[state.state]}</p>
      <p className="mt-3 text-sm text-muted-foreground">
        {state.state === 'private' && 'Only the people in this plan can see it.'}
        {state.state === 'unlisted' && 'Anyone with the link can see and copy the version you shared. It is not listed anywhere.'}
        {state.state === 'public' && 'Listed in Discover Event Plans. Anyone can see and copy the version you shared.'}
        {state.state === 'hidden' && 'Nobody else can see or copy it. Fix the plan and publish it as public, so an admin can check it again.'}
      </p>
      {state.hidden_reason && <p className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"><span className="font-semibold text-destructive">Why it was taken down.</span> {state.hidden_reason}</p>}
      {state.live_version !== null && state.state !== 'hidden' && state.published_at && <p className="mt-1 text-sm text-muted-foreground">People see the version you shared on {planTime(state.published_at)}. Later changes to your plan are not shared until you publish again.</p>}
      {review?.status === 'pending' && <p className="mt-3 rounded-md bg-muted p-3 text-sm"><span className="font-semibold">Waiting for review.</span> An admin checks this version first. Sent on {planTime(review.submitted_at)}.</p>}
      {review?.status === 'rejected' && <p className="mt-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm"><span className="font-semibold text-destructive">Your last version was not approved.</span> {review.reason}</p>}
      {url && state.state !== 'hidden' && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button asChild variant="outline" className="h-11"><Link href={`/event-plans/${state.slug}`}>View shared plan</Link></Button>
          <Button type="button" variant="outline" className="h-11" onClick={async () => setCopied((await copyToClipboard(url)) ? 'Link copied' : `Copy failed. The link is ${url}`)}>Copy link</Button>
          <p role="status" className="text-sm break-all">{copied}</p>
        </div>
      )}
      {(state.views > 0 || state.copies > 0) && <p className="mt-3 flex flex-wrap gap-x-5 text-sm text-muted-foreground"><span>{state.views.toLocaleString('en-PH')} {state.views === 1 ? 'view' : 'views'}</span><span>Copied by {state.copies.toLocaleString('en-PH')} {state.copies === 1 ? 'person' : 'people'}</span></p>}
    </section>
  )
}

/** needsReview: an admin took the plan down, so its next version waits for an admin and cannot be shared by link. */
function PublishForm({ plan, needsReview, onPublished }: { plan: Plan; needsReview: boolean; onPublished: (state: PlanPublication, visibility: 'unlisted' | 'public') => void }) {
  const photos = plan.inspirations.flatMap((entry) => (entry.photo ? [entry.photo] : []))
  const [choices, setChoices] = useState<PublishChoices>({ creator_name: plan.owner_name?.split(' ')[0] ?? '', include_budget: false, include_suppliers: true, include_inspiration: true, cover: null })
  const [visibility, setVisibility] = useState<'unlisted' | 'public'>('public')
  const [consent, setConsent] = useState(false)
  // The preview and the choices it was made with. What was agreed to is what was shown: any change asks for a new preview and a new yes.
  const [shown, setShown] = useState<{ choices: PublishChoices; content: PlanPreview; toHeading: boolean } | null>(null)
  const content = shown?.choices === choices ? shown.content : null
  const preview = useMutation({
    mutationFn: ({ used }: { used: PublishChoices; toHeading: boolean }) => previewPlan(plan.id, used),
    onSuccess: (next, { used, toHeading }) => {
      setShown({ choices: used, content: next, toHeading })
      setConsent(false)
    },
  })
  const sending = useRef(false) // a double click comes before the button is disabled
  const publish = useMutation({
    onSettled: () => { sending.current = false },
    mutationFn: (key: string) => publishPlan(plan.id, { ...choices, visibility, consent: true, preview_key: key }),
    onSuccess: (state) => onPublished(state, visibility),
    onError: (cause) => {
      // Someone changed the plan after the preview: the message stays while the new preview loads.
      if (toApiError(cause).code !== 'PLAN_CHANGED') return
      setConsent(false)
      preview.mutate({ used: choices, toHeading: false })
    },
  })
  const choose = (change: Partial<PublishChoices>) => {
    setChoices({ ...choices, ...change })
    setConsent(false)
    preview.reset()
    publish.reset()
  }
  // The preview opens below the button; after a refused publish the message there comes first.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (shown?.toHeading) heading.current?.focus() }, [shown])
  const refused = publish.error ? toApiError(publish.error) : null
  const error = preview.error ? toApiError(preview.error) : null
  const errors = fieldErrors(refused ?? error)
  const includes = [
    ['include_budget', 'Planned budget', 'Your total and planned amounts. Never what you paid.', WalletIcon],
    ['include_suppliers', 'Suppliers', 'The names of the suppliers in your plan, except those you are not choosing.', StoreFrontIcon],
    ['include_inspiration', 'Inspiration', 'Photos and ideas, without your notes.', ImagesIcon],
  ] as const

  return (
    <div className="mt-10">
      <h3 className="text-xl font-semibold">Share a version of this plan</h3>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">Other people can use it as the start of their own plan. They get a copy: nobody can change yours.</p>
      <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
        <div className="rounded-lg bg-brand-subtle p-4 sm:p-5">
          <h4 className="flex items-center gap-2 text-base font-semibold"><CheckCircleIcon aria-hidden="true" className="size-5 shrink-0 text-brand-strong" />Always shared</h4>
          <p className="mt-2">The plan name, theme, style, colors, description, town, number of guests, checklist, milestones, and the times and titles of your event day. Dates are shown as "3 months before", not as your event date.</p>
        </div>
        <div className="rounded-lg bg-muted p-4 sm:p-5">
          <h4 className="flex items-center gap-2 text-base font-semibold"><LockIcon aria-hidden="true" className="size-5 shrink-0" />Never shared</h4>
          <p className="mt-2">Your account, email and event date, the people in the plan, notes, actual costs, payments, quotations, supplier statuses, inquiries and messages.</p>
          <p className="mt-1">If you or someone in this plan has a business on foreventsPh, that business is left out too.</p>
        </div>
      </div>
      <form
        className="mt-6 grid max-w-2xl gap-5"
        onSubmit={(event) => { event.preventDefault(); if (preview.isPending) return; publish.reset(); preview.mutate({ used: choices, toHeading: true }) }}
      >
        <Field id="creator-name" label="Name people see" hint="A first name or nickname is enough." error={errors.creator_name}>
          {(props) => <input {...props} required minLength={2} maxLength={80} value={choices.creator_name} onChange={(event) => choose({ creator_name: event.target.value })} />}
        </Field>
        <fieldset>
          <legend className={labelClass}>Also share</legend>
          <div className="mt-2 grid gap-2">
            {includes.map(([key, label, hint, Icon]) => (
              <label key={key} className={tileClass}>
                <input type="checkbox" checked={choices[key]} onChange={(event) => choose({ [key]: event.target.checked })} className="mt-0.5 size-5 shrink-0 accent-primary outline-none" />
                <span className="min-w-0 flex-1 font-semibold">{label}<span className="block font-normal text-muted-foreground">{hint}</span></span>
                <Icon aria-hidden="true" className="size-6 shrink-0 text-brand-strong" />
              </label>
            ))}
          </div>
        </fieldset>
        {choices.include_inspiration && photos.length > 1 && (
          <fieldset>
            <legend className={labelClass}>Cover photo</legend>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {photos.map((photo, i) => (
                <label key={photo.id} className="relative cursor-pointer rounded-lg has-checked:ring-2 has-checked:ring-primary has-focus-visible:ring-2 has-focus-visible:ring-ring">
                  <input type="radio" name="cover" className="absolute top-2 left-2 z-10 size-5 accent-primary" checked={(choices.cover ?? photos[0].id) === photo.id} onChange={() => choose({ cover: photo.id })} aria-label={`Photo ${i + 1} by ${photo.supplier.name}`} />
                  <FadeImage src={photo.url ?? undefined} srcSet={photo.srcset ?? undefined} sizes="150px" alt="" loading="lazy" className="aspect-square w-full rounded-lg object-cover" />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {/* aria-disabled instead of disabled, here and below, so a refusal leaves the keyboard focus on the button. */}
        <div><Button type="submit" variant={content ? 'outline' : 'default'} size="lg" className="aria-disabled:opacity-50" aria-disabled={preview.isPending}>{preview.isPending ? 'Preparing…' : content ? 'Refresh preview' : 'See what people will see'}</Button></div>
        {error && !errors.creator_name && <FormAlert error={withFieldMessage(error)} />}
      </form>

      {content && (
        <section aria-label="Preview" className="mt-8">
          <h3 ref={heading} tabIndex={-1} className="scroll-mt-20 text-xl font-semibold outline-none">Preview</h3>
          <div className="mt-3 rounded-xl border border-border p-4 sm:p-6">
            <p className="text-2xl font-semibold break-words">{content.title}</p>
            <p className="mt-1 mb-6 flex flex-wrap gap-x-4 text-sm text-muted-foreground"><span className="inline-flex items-center gap-1.5"><EventIcon type={content.event_type.slug} className="size-4 shrink-0" />{content.event_type.name}</span>{content.location && <span className="inline-flex items-center gap-1.5"><MapPinIcon aria-hidden="true" className="size-4 shrink-0" />{content.location.name}</span>}<span>Shared by {content.creator_name}</span></p>
            <PlanContentView content={content} eventType={plan.event_type.slug} level={3} />
          </div>
          <form className="mt-6 grid max-w-2xl gap-5" onSubmit={(event) => { event.preventDefault(); if (sending.current || preview.isPending) return; sending.current = true; publish.mutate(content.preview_key) }}>
            <fieldset>
              <legend className={labelClass}>Who can find it?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {([['public', 'Everyone', needsReview ? 'Listed in Discover Event Plans after an admin checks it.' : 'Listed in Discover Event Plans right away.', GlobeIcon], ['unlisted', 'People with the link', 'Works right away. Anyone who gets the link can open and copy it.', LinkIcon]] as const).map(([value, label, hint, Icon]) => (
                  <label key={value} className={tileClass}>
                    <input type="radio" name="visibility" checked={visibility === value} onChange={() => { setVisibility(value); setConsent(false) }} className="mt-0.5 size-5 shrink-0 accent-primary outline-none" />
                    <span className="min-w-0 flex-1 font-semibold">{label}<span className="block font-normal text-muted-foreground">{hint}</span></span>
                    <Icon aria-hidden="true" className="size-6 shrink-0 text-brand-strong" />
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
              <span>I agree to share this version. I know people can copy it, and copies they already made stay with them when I stop sharing.</span>
            </label>
            {refused && <FormAlert error={withFieldMessage(refused)} />}
            <div><Button type="submit" size="lg" className="aria-disabled:opacity-50" aria-disabled={publish.isPending || preview.isPending}>{publish.isPending ? 'Sending…' : visibility === 'unlisted' ? 'Share by link' : needsReview ? 'Send for review' : 'Publish'}</Button></div>
          </form>
        </section>
      )}
    </div>
  )
}

/** Owner only. Readers see a fixed version, never the plan itself. */
export function PublishTab({ plan }: PlanTabProps) {
  const client = useQueryClient()
  const key = eventPlanKeys.publication(plan.id)
  const query = useQuery({ queryKey: key, queryFn: () => getPlanPublication(plan.id) })
  const state = query.data
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const show = (state: PlanPublication, text: string) => {
    client.setQueryData(key, state)
    // The plan's own copy of the state, its activity list and the public pages.
    void client.invalidateQueries({ queryKey: eventPlanKeys.plan(plan.id), exact: true })
    void client.invalidateQueries({ queryKey: [...eventPlanKeys.mine, 'list'] })
    void client.invalidateQueries({ queryKey: ['event-plans'] })
    setNote(text)
    window.scrollTo(0, 0)
  }
  const unpublish = useMutation({ mutationFn: () => unpublishPlan(plan.id), onSuccess: (next) => show(next, live ? 'Your plan is no longer shared.' : 'Withdrawn from review. Your plan is still not shared.') })
  const live = state?.state === 'unlisted' || state?.state === 'public'

  return (
    <div>
      <TabHeader title="Share your plan" text="Sharing is your choice. Your plan is private until you publish a version of it." />
      <p role="status" className={note ? 'mt-4 rounded-lg bg-brand-subtle px-4 py-3 text-sm font-semibold' : 'sr-only'}>{note}</p>
      {query.isPending ? <div className="mt-6"><SkeletonPanel label="Loading sharing…" lines={3} /></div>
        : !state ? <div className="mt-6"><FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} /></div> : <>
          <State state={state} />
          {(live || state.review?.status === 'pending') && (
            <div className="mt-3">
              {unpublish.isError && <div className="mb-3"><FormAlert error={toApiError(unpublish.error)} /></div>}
              <Button type="button" variant="ghost" className="h-11 text-destructive" disabled={unpublish.isPending} onClick={() => setAsking(true)}>{unpublish.isPending ? 'Stopping…' : live ? 'Stop sharing' : 'Withdraw from review'}</Button>
            </div>
          )}
          {state.suspended
            ? <p className="mt-6 rounded-lg bg-muted p-4">An admin stopped you from publishing plans. <Link href="/contact" className="inline-flex min-h-11 items-center font-semibold underline">Contact us</Link> if you think this is a mistake.</p>
            : <PublishForm key={`${state.live_version}-${state.review?.version}`} plan={plan} needsReview={state.state === 'hidden'} onPublished={(next, visibility) => show(next, next.review?.status === 'pending' ? 'Sent. We tell you when an admin has checked it.' : visibility === 'public' ? 'Your plan is public. People can find it in Discover Event Plans.' : 'Shared. Copy the link below to send it to people.')} />}
        </>}
      <ConfirmDialog open={asking} {...(!live
        ? { title: 'Withdraw from review?', description: 'No admin checks this version, and it is not shared. You can send your plan again later.', confirmLabel: 'Withdraw', dismissLabel: 'Keep in review' }
        : { title: 'Stop sharing this plan?', description: 'The link stops working and nobody can make new copies. Copies people already made stay with them.', confirmLabel: 'Stop sharing', dismissLabel: 'Keep sharing' })} onClose={() => setAsking(false)} onConfirm={() => { setAsking(false); unpublish.mutate() }} />
    </div>
  )
}
