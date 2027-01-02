import { Optional } from '@/components/ui/label-text'
import { labelClass, underLabelClass as fieldClass } from '@/components/ui/field-class'
import { Link } from '@inertiajs/react'
import { CloseIcon } from 'dafyn'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Plan } from '@/lib/event-plans'
import type { PublicSupplier } from '@/lib/public/discovery'
import { getAvailabilityOn, submitPublicInquiry } from '@/lib/public/discovery'
import { toApiError } from '@/lib/api'
import { packagePrice, perHead, peso, servicePrice } from '@/lib/format/price'
import { buildInquiryMessage } from '@/lib/public/inquiry-message'
import { myInquiriesKey } from '@/lib/public/my-inquiries'
import { recordContactClick } from '@/lib/public/supplier-activity'
import { listEventTypes, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { useBackToClose } from '@/hooks/use-back-to-close'
import { HelpLink } from '@/components/help/help-link'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'

/** `interest`: the offer the customer picked on the profile, as `package:{name}` or `service:{name}`; it wins over a saved draft. */
type Props = {
  supplier: PublicSupplier
  interest?: string
  /** The event date the customer searched for; a saved draft wins. */
  date?: string
  /** The date the customer pressed in the supplier's calendar; it wins over a saved draft. */
  pickedDate?: string
  /** Gets focus on close when the button that opened the form is gone by then (it sat in another dialog). */
  returnTo?: HTMLElement | null
  /** Sent from an event plan: its details are filled in and the plan remembers the inquiry. */
  plan?: Plan
  onClose: () => void
}

/** Fields that show the server's own answer under them. */
const CHECKED = ['contact_name', 'contact_mobile', 'contact_email', 'event_date', 'event_time', 'guest_count', 'budget', 'message']

/** Messenger drops very long links. */
const LINK_TEXT_LIMIT = 1500

/** m.me link that pre-fills the message (`?text=`). Messenger may ignore it, so the text is also copied. */
function messengerLinkWithText(url: string, build: (notes: string) => string, notes: string) {
  let text = build(notes)
  // Shorten only the notes, so the contact details and the reference always arrive. Cut by character, never inside an emoji.
  if (text.length > LINK_TEXT_LIMIT) {
    const room = Math.max(0, LINK_TEXT_LIMIT - build('…').length)
    let short = ''
    for (const char of notes) {
      if (short.length + char.length > room) break
      short += char
    }
    text = build(`${short}…`)
  }
  return `${url}${url.includes('?') ? '&' : '?'}text=${encodeURIComponent(text)}`
}

/** One price for the whole job. A price per person or per hour is no budget by itself. */
const forTheWholeJob = (basis: string | null | undefined) => !basis || basis.replace('_', ' ') === 'per event'

type Priced = { from: number | null; to: number | null; type: string | null | undefined }
/**
 * Budgets to choose from, made from the listed price (owner 2026-12-27), so nobody types 50 for a 100,000 package by accident.
 * A lower amount stays possible, as a choice of its own: the supplier can then offer something smaller.
 */
function budgetChoices({ from, to, type }: Priced) {
  if (!from) return []
  const amount = (value: number, note = '') => ({ value: String(value), label: `${peso(value)}${note}` })
  const middle = to ? Math.round((from + to) / 2) : 0
  return [
    amount(from, type === 'fixed' ? ' (listed price)' : ' (starting price)'),
    ...(to && to > from ? [...(middle > from && middle < to ? [amount(middle)] : []), amount(to, ' (highest price)')] : []),
    ...(type === 'starting_at' ? [{ value: 'higher', label: `More than ${peso(from)}` }] : []),
    { value: 'lower', label: `Less than ${peso(from)}` },
  ]
}

/** What was typed, per account and supplier, so closing the form by accident loses nothing. In memory only: a reload clears it. */
const drafts = new Map<string, Record<string, string>>()

export function SupplierInquiryDialog({ supplier, interest, date: searched, pickedDate, returnTo, plan, onClose }: Props) {
  const close = useBackToClose(onClose)
  const queryClient = useQueryClient()
  // Signed-in customers start with their account name, email and mobile (WP-2.6); they can edit them.
  const { data: account } = useMe()
  const me = account?.roles.includes('customer') ? account : null
  // A package and a service can share a name ("Wedding"): each keeps its own option, keyed by kind.
  const offers = [
    ...supplier.packages.map((item) => ({ key: `package:${item.name}`, id: item.id, kind: 'package', name: item.name, price: `${packagePrice(item)}${perHead(supplier.presentation, item)}`, type: item.price_type, ...(item.price_type !== 'on_request' && forTheWholeJob(item.price_basis) && !perHead(supplier.presentation, item) ? { from: Number(item.price_from) || null, to: Number(item.price_to) || null } : { from: null, to: null }) })),
    ...supplier.services.map((item) => ({ key: `service:${item.name}`, id: undefined, kind: 'service', name: item.name, price: servicePrice(item), type: item.price_to ? 'range' : 'starting_at', ...(forTheWholeJob(item.price_unit) ? { from: Number(item.price_from) || null, to: Number(item.price_to) || null } : { from: null, to: null }) })),
  ]
    .filter((item, index, all) => all.findIndex((other) => other.key === item.key) === index)
    .map((item, _, all) => ({ ...item, clash: all.some((other) => other.name === item.name && other.kind !== item.kind) }))
  const draftKey = `${account?.id ?? 'guest'}:${supplier.slug}${plan ? `:${plan.id}` : ''}`
  const draft = drafts.get(draftKey) ?? {}
  const [offerKey, setOfferKey] = useState(interest ?? draft.interest ?? '')
  const offer = offers.find((item) => item.key === offerKey)
  const choices = offer ? budgetChoices(offer) : []
  /** A fixed price is filled in. Within a range nothing is: the supplier would read it as what the customer agreed to pay. */
  const defaultChoice = (key: string) => {
    const next = offers.find((item) => item.key === key)
    return next?.type === 'fixed' && next.from ? String(next.from) : ''
  }
  const [budgetChoice, setBudgetChoice] = useState(() => (draft.interest === offerKey && choices.some((item) => item.value === draft.budget_choice) ? draft.budget_choice : defaultChoice(offerKey)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  /** For an input: which text says what is wrong with it. */
  const describe = (name: string, also?: string) => ({ 'aria-invalid': !!fieldErrors[name] || undefined, 'aria-describedby': [fieldErrors[name] && `inquiry-${name}-error`, also].filter(Boolean).join(' ') || undefined })
  const problem = (name: string) => fieldErrors[name] && <p id={`inquiry-${name}-error`} role="alert" className="mt-2 field-error">{fieldErrors[name]}</p>
  // A guest cannot be answered in Messages, so the supplier needs a number or an email (the server checks it too).
  const [noContact, setNoContact] = useState(false)
  const mobile = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [opened, setOpened] = useState(false)
  /** Where a guest can be answered outside Messenger. */
  const [replyTo, setReplyTo] = useState('')
  const [messageToCopy, setMessageToCopy] = useState('')
  const [messengerUrl, setMessengerUrl] = useState('')
  const [spamBlocked, setSpamBlocked] = useState(false)
  const [today] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))
  // The plan's event type or town can be missing from the supplier's own lists; the supplier can still say yes.
  const withPlans = (list: { slug: string; name: string }[], own?: { slug: string; name: string } | null) => (!own || list.some((item) => item.slug === own.slug) ? list : [...list, own])
  // A supplier that listed no events takes any: an empty list would look broken.
  const anyEvent = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes, staleTime: 300_000, enabled: supplier.event_types.length === 0 })
  const eventTypes = withPlans(supplier.event_types.length > 0 ? supplier.event_types : anyEvent.data ?? [], plan?.event_type)
  const places = withPlans(supplier.service_areas, plan?.location)
  // Opened from an offer (owner 2026-12-27): what the offer and the profile already say is filled in. Date, guests and budget are never guessed.
  const chosen = supplier.packages.find((item) => interest === `package:${item.name}`)
  const offerEvent = plan ? undefined : eventTypes.find((item) => item.name === chosen?.full_event)?.slug
  const onlyPlace = interest && places.length === 1 ? places[0].slug : ''
  // What the customer changed about this offer wins over what we filled in, also when they emptied it.
  const drafted = draft.interest === offerKey
  const starter = interest
    ? `Please send me the full details: the final price, ${chosen?.full_event ? 'which suppliers will do my event, ' : ''}what you need from me, and how to reserve my date.`
    : ''
  const saved = messengerUrl !== '' && !spamBlocked
  // A date the supplier cannot take is said before the message is sent, never refused: the customer may have another date in mind.
  const [date, setDate] = useState(pickedDate ?? draft.event_date ?? (plan?.event_date && plan.event_date >= today ? plan.event_date : searched && searched >= today ? searched : ''))
  const said = useQuery({ queryKey: ['public-supplier', supplier.slug, 'availability', date], queryFn: () => getAvailabilityOn(supplier.slug, date), enabled: /^2\d{3}-\d{2}-\d{2}$/.test(date) && date >= today, staleTime: 60_000 })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const element = event.currentTarget
    const form = new FormData(element)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const budget = /^\d/.test(value('budget_choice')) ? value('budget_choice') : value('budget')
    setError('')
    setFieldErrors({})
    if (!me && !value('contact_mobile') && !value('contact_email')) {
      setNoContact(true)
      mobile.current?.focus()
      return
    }
    setBusy(true)
    const popup = window.open('about:blank', '_blank')
    if (popup) popup.opener = null

    // The API takes the offer's name; the Messenger text also says which one when a name is shared.
    const picked = offers.find((item) => item.key === value('interest'))
    try {
      const result = await submitPublicInquiry(supplier.slug, {
        contact_name: value('contact_name'),
        ...(value('contact_email') ? { contact_email: value('contact_email') } : {}),
        ...(value('contact_mobile') ? { contact_mobile: value('contact_mobile') } : {}),
        preferred_contact_method: 'messenger',
        ...(value('event_type') ? { event_type: value('event_type') } : {}),
        ...(value('event_date') ? { event_date: value('event_date') } : {}),
        ...(value('event_time') ? { event_time: value('event_time') } : {}),
        ...(value('location') ? { location: value('location') } : {}),
        ...(value('guest_count') ? { guest_count: Number(value('guest_count')) } : {}),
        ...(budget ? { budget: Number(budget) } : {}),
        ...(picked ? { interest: picked.name, ...(picked.id ? { package: picked.id } : {}) } : {}),
        ...(value('message') ? { message: value('message') } : {}),
        ...(plan && me ? { event_plan: plan.id } : {}),
        consent: true,
      })
      void queryClient.invalidateQueries({ queryKey: myInquiriesKey }) // the customer's own list, flagged ones included

      if (result.spam_flagged) {
        popup?.close()
        setSpamBlocked(true)
        return
      }

      drafts.delete(draftKey)
      const build = (message: string) => buildInquiryMessage({
        supplierName: result.supplier_name,
        reference: result.id.toUpperCase(),
        contactName: value('contact_name'),
        email: value('contact_email'),
        mobile: value('contact_mobile'),
        interest: picked ? (picked.clash ? `${picked.name} (${picked.kind}, ${picked.price})` : picked.name) : '',
        eventType: eventTypes.find((item) => item.slug === value('event_type'))?.name ?? value('event_type'),
        eventDate: value('event_date'),
        eventTime: value('event_time'),
        location: places.find((item) => item.slug === value('location'))?.name ?? value('location'),
        guests: value('guest_count'),
        budget,
        message,
      })
      const formatted = build(value('message'))
      const messengerLink = messengerLinkWithText(result.messenger_url, build, value('message'))
      setReplyTo([value('contact_mobile'), value('contact_email')].filter(Boolean).join(' or '))
      setMessageToCopy(formatted)
      setMessengerUrl(messengerLink)

      try {
        await navigator.clipboard.writeText(formatted)
        setCopied(true)
      } catch {
        setCopied(false)
      }

      if (popup) {
        popup.location.replace(messengerLink)
        setOpened(true)
        void recordContactClick(supplier.slug)
      }
    } catch (cause) {
      popup?.close()
      const failure = toApiError(cause)
      const found: Record<string, string> = {}
      const other: string[] = []
      if (failure.status === 422 && failure.details && typeof failure.details === 'object') {
        for (const [name, messages] of Object.entries(failure.details)) {
          if (!Array.isArray(messages) || typeof messages[0] !== 'string') continue
          if (CHECKED.includes(name) && element.elements.namedItem(name)) found[name] = messages[0]
          else other.push(messages[0])
        }
      }
      setFieldErrors(found)
      const first = CHECKED.find((name) => found[name])
      setError(other[0] ?? (first ? '' : failure.message))
      if (first) (element.elements.namedItem(first) as HTMLElement).focus()
    } finally {
      setBusy(false)
    }
  }

  async function copyAgain() {
    setCopied(false) // so a second copy is announced again
    try {
      await navigator.clipboard.writeText(messageToCopy)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  // Radix Dialog: focus trap, Escape, initial focus and focus return (WCAG 2.2 AA); a full-screen sheet below sm.
  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          if (!returnTo) return
          event.preventDefault()
          returnTo.focus()
        }}
        className="inset-0 block h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 scroll-pb-24 gap-0 overflow-y-auto rounded-none bg-background p-5 text-base text-foreground shadow-xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <DialogTitle className="text-xl leading-tight font-semibold">Message {supplier.name}</DialogTitle>
            <DialogDescription className="mt-1">{saved ? `${supplier.name} replies to you directly.` : `Tell ${supplier.name} about your event and ask for a price. It is free.`}</DialogDescription>
            {!saved && supplier.verification_status !== 'verified' && <p className="mt-1 text-sm text-muted-foreground">Not verified yet: foreventsPh has not checked proof of this business.</p>}
          </div>
          <Button type="button" variant="ghost" className="-mt-2 -mr-2 size-11 shrink-0" aria-label="Close" onClick={close}><CloseIcon aria-hidden="true" /></Button>
        </div>

        <div className={saved ? 'mt-6 rounded-lg border border-border bg-muted/40 p-4' : undefined}>
          {/* Always mounted so screen readers announce the text when it appears. */}
          <div role="status">
            {saved && <>
              <h3 className="font-semibold">Your inquiry is sent</h3>
              <p className="mt-2 text-sm text-muted-foreground">{supplier.name} can see it in foreventsPh. {opened ? 'Messenger opened in a new tab with the same message filled in.' : 'To write in Messenger too, open it: your message is filled in there.'} {copied ? 'If the message box is empty, paste it: it is already copied.' : 'If the message box is empty, copy the message below and paste it.'} In Messenger it is sent only when you tap Send there.</p>
            </>}
          </div>
          {saved && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild variant={opened ? 'outline' : 'default'} className="h-11"><a href={messengerUrl} target="_blank" rel="noreferrer" onClick={() => { setOpened(true); void recordContactClick(supplier.slug) }}>Open Messenger</a></Button>
              <Button type="button" variant="outline" className="h-11" onClick={copyAgain}>{copied ? 'Copy again' : 'Copy message'}</Button>
            </div>
          )}
        </div>
        {spamBlocked ? (
          <div role="alert" className="mt-6 rounded-lg border border-border bg-muted/40 p-4">
            <h3 className="font-semibold">Message blocked by spam protection</h3>
            <p className="mt-2 text-sm text-muted-foreground">Your inquiry went to the supplier's filtered list, and they were not told about it, because it looked like spam. Remove repeated text or links, then send it again.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" className="h-11 px-5" onClick={() => setSpamBlocked(false)}>Edit message</Button>
              <Button type="button" variant="outline" className="h-11 px-5" onClick={close}>Close</Button>
            </div>
          </div>
        ) : saved ? (
          <div className="mt-4 space-y-4">
            <div className="text-sm">
              <h3 className="font-semibold">What happens next</h3>
              <p className="mt-1 text-muted-foreground">{supplier.name} can answer you in Messenger{me ? ', or here under your inquiries' : ` or at ${replyTo}`}. No answer after two days? Message another supplier.</p>
              <HelpLink to="no-reply">The supplier does not answer</HelpLink>
            </div>
            <label className={labelClass}>Prepared message <textarea readOnly value={messageToCopy} className={fieldClass + ' min-h-40'} onFocus={(event) => event.currentTarget.select()} /></label>
            <div className="flex flex-wrap gap-2">
              {me && <Button asChild variant="outline" className="h-11"><Link href="/account/inquiries" replace>See your inquiries</Link></Button>}
              <Button type="button" variant="ghost" className="h-11" onClick={close}>Close</Button>
            </div>
          </div>
        ) : (
          <form
            key={me?.id ?? 'guest'}
            onSubmit={submit}
            onChange={(event) => {
              const typed = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, String(value)]))
              delete typed.consent // agreed again each time
              drafts.set(draftKey, typed)
              if (typed.contact_mobile?.trim() || typed.contact_email?.trim()) setNoContact(false)
              const { name } = event.target as unknown as HTMLInputElement
              if (fieldErrors[name]) setFieldErrors((old) => ({ ...old, [name]: '' }))
            }}
            className="mt-6 grid gap-5">
            <p className="text-sm text-muted-foreground">{me ? 'Only your name is required.' : `Add your name, and a mobile number or email so ${supplier.name} can reply.`}{interest && ' We filled in what we know about this offer. Change anything you like.'}</p>
            {!account && supplier.packages.some((item) => item.full_event && interest === `package:${item.name}`) && <p className="rounded-lg bg-brand-subtle p-3 text-sm">Sign in before you send this if you want to run the event with this organizer in a shared plan here.</p>}
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelClass}>Your name *
                  <input name="contact_name" {...describe('contact_name')} required data-missing="Enter your name." minLength={2} maxLength={150} autoComplete="name" defaultValue={draft.contact_name ?? me?.name ?? ''} className={fieldClass} />
                </label>
                {problem('contact_name')}
              </div>
              <div>
                <label className={labelClass}>{me ? <>Mobile number <Optional /></> : 'Mobile number'}
                  <input ref={mobile} name="contact_mobile" type="tel" maxLength={20} pattern="(?=(?:\D*\d){7})[+0-9\(\) .\-]{7,20}" title="Enter a mobile number like 0917 123 4567." {...describe('contact_mobile', noContact ? 'inquiry-no-contact' : undefined)} {...(noContact && { 'aria-invalid': true })} autoComplete="tel" defaultValue={draft.contact_mobile ?? me?.mobile_number ?? ''} className={fieldClass} />
                </label>
                {problem('contact_mobile')}
              </div>
              <div>
                <label className={labelClass}>{me ? <>Email <Optional /></> : 'Email'}
                  <input name="contact_email" type="email" maxLength={255} {...describe('contact_email', noContact ? 'inquiry-no-contact' : undefined)} {...(noContact && { 'aria-invalid': true })} autoComplete="email" defaultValue={draft.contact_email ?? me?.email ?? ''} className={fieldClass} />
                </label>
                {problem('contact_email')}
              </div>
              {noContact && <p id="inquiry-no-contact" role="alert" className="field-error sm:col-span-2">Add your mobile number or email, so {supplier.name} can reply.</p>}
              <h3 className="mt-2 border-t border-border pt-5 text-lg font-semibold sm:col-span-2">About your event <Optional /></h3>
              {offers.length > 0 && (
                <label className={`${labelClass} sm:col-span-2`}>Service or package <Optional />
                  <select name="interest" value={offerKey} onChange={(event) => { setOfferKey(event.target.value); setBudgetChoice(defaultChoice(event.target.value)) }} className={fieldClass}>
                    <option value="">Not sure yet</option>
                    {offers.map((item) => <option key={item.key} value={item.key}>{item.name}{item.clash ? ` (${item.kind})` : ''} · {item.price}</option>)}
                  </select>
                </label>
              )}
              <label className={labelClass}>Event type
                <select name="event_type" defaultValue={(drafted ? draft.event_type : undefined) ?? offerEvent ?? (draft.event_type || (plan?.event_type.slug ?? ''))} className={fieldClass}>
                  <option value="">Select event type</option>
                  {eventTypes.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
              </label>
              <div>
                <label className={labelClass}>Event location
                  <select name="location" aria-describedby="inquiry-places" defaultValue={draft.location || (plan?.location?.slug ?? onlyPlace)} className={fieldClass}>
                    <option value="">Select location</option>
                    {places.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                  </select>
                </label>
                <p id="inquiry-places" className="mt-2 text-sm text-muted-foreground">Places {supplier.name} serves. Another place? Write it in your message.</p>
              </div>
              <div>
                <label className={labelClass}>Event date
                  <input name="event_date" type="date" {...describe('event_date')} value={date} onChange={(event) => setDate(event.target.value)} min={today} className={fieldClass} />
                  <span aria-live="polite" className={`text-sm font-normal empty:hidden ${said.data === 'available' ? 'text-success' : said.data === 'not_set' ? 'text-muted-foreground' : 'text-warning'}`}>
                    {said.data && {
                      available: `${supplier.name} marked this date as available. Ask to be sure: it is not reserved yet.`,
                      limited: `${supplier.name} has limited availability on this date. Ask what is still possible.`,
                      unavailable: `${supplier.name} marked this date as not available. You can still ask, or choose another date.`,
                      not_set: `${supplier.name} has not said whether this date is free. Ask in your message.`,
                    }[said.data]}
                  </span>
                </label>
                {problem('event_date')}
              </div>
              <div>
                <label className={labelClass}>Start time
                  <input name="event_time" type="time" {...describe('event_time')} defaultValue={draft.event_time ?? plan?.event_time ?? ''} className={fieldClass} />
                </label>
                {problem('event_time')}
              </div>
              <div>
                <label className={labelClass}>Estimated guests
                  <input name="guest_count" type="number" {...describe('guest_count')} defaultValue={draft.guest_count ?? plan?.guest_count ?? ''} min="1" max="65535" className={fieldClass} />
                </label>
                {problem('guest_count')}
              </div>
              {choices.length > 0 ? <>
                <label className={labelClass}>Your budget <Optional />
                  <select name="budget_choice" value={budgetChoice} onChange={(event) => setBudgetChoice(event.target.value)} aria-describedby="inquiry-listed-price" className={fieldClass}>
                    <option value="">Not sure yet</option>
                    {choices.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                  <span id="inquiry-listed-price" className="mt-2 block text-sm font-normal text-muted-foreground">Listed price: {offer?.price}</span>
                </label>
                {(budgetChoice === 'lower' || budgetChoice === 'higher') && offer?.from && (
                  <div>
                    <label className={labelClass}>Your amount (PHP)
                      <input name="budget" type="number" {...describe('budget')} required defaultValue={draft.budget ?? ''} min={budgetChoice === 'higher' ? offer.from : 1} max={budgetChoice === 'lower' ? offer.from : undefined} step="0.01" className={fieldClass} />
                      {budgetChoice === 'lower' && <span className="mt-2 block text-sm font-normal text-muted-foreground">{supplier.name} may suggest something smaller, or say no.</span>}
                    </label>
                    {problem('budget')}
                  </div>
                )}
              </> : (
                <div>
                  <label className={labelClass}>Estimated budget (PHP)
                    <input name="budget" type="number" {...describe('budget')} defaultValue={draft.budget ?? ''} min="0" step="0.01" className={fieldClass} />
                  </label>
                  {problem('budget')}
                </div>
              )}
            </div>
            <div>
              <label className={labelClass}>Message <Optional />
                <textarea name="message" {...describe('message')} defaultValue={(drafted ? draft.message : undefined) ?? (draft.message || starter)} maxLength={5000} rows={4} className={fieldClass} placeholder="Anything else the supplier should know…" />
              </label>
              {problem('message')}
            </div>
            {supplier.inquiry_consent ? (
              <label className="flex items-start gap-3 text-sm text-muted-foreground">
                <input name="consent" type="checkbox" required data-missing="Tick this box to send your inquiry." className="mt-0.5 size-5 shrink-0 accent-primary" />
                <span>{supplier.inquiry_consent.replaceAll('{supplier_name}', supplier.name)}</span>
              </label>
            ) : <p role="alert" className="field-error">Inquiries are temporarily unavailable. Please try again later.</p>}
            {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <p className="text-sm text-muted-foreground">{supplier.name} gets your inquiry in foreventsPh. Messenger also opens with your message filled in; there it is sent only when you tap Send.</p>
            <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 flex items-center justify-end gap-3 border-t border-border bg-background px-5 py-3 sm:-bottom-7 sm:-mx-7 sm:-mb-7 sm:px-7 sm:py-4">
              <Button type="button" variant="ghost" className="h-11" onClick={close}>Cancel</Button>
              <Button type="submit" className="h-11 px-5 max-sm:flex-1" disabled={busy || !supplier.inquiry_consent}>{busy ? 'Sending inquiry…' : 'Send and open Messenger'}</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
