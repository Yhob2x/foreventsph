import { useState } from 'react'
import type { FormEvent } from 'react'
import type { PublicSupplier } from '@/lib/public/discovery'
import { submitPublicInquiry } from '@/lib/public/discovery'
import { packagePrice, servicePrice } from '@/lib/format/price'
import { buildInquiryMessage } from '@/lib/public/inquiry-message'
import { recordContactClick } from '@/lib/public/supplier-activity'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'

type Props = { supplier: PublicSupplier; onClose: () => void }

const fieldClass = 'mt-1 min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30'
const labelClass = 'block text-sm font-medium'
const currentDate = new Date()
const minimumEventDate = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`

/** m.me link that pre-fills the message (`?text=`). Messenger may ignore it, so the text is also copied. */
function messengerLinkWithText(url: string, text: string) {
  return `${url}${url.includes('?') ? '&' : '?'}text=${encodeURIComponent(text.slice(0, 1500))}`
}

export function SupplierInquiryDialog({ supplier, onClose }: Props) {
  // Signed-in customers start with their account name, email and mobile (WP-2.6); they can edit them.
  const { data: account } = useMe()
  const me = account?.roles.includes('customer') ? account : null
  const offers = [
    ...supplier.services.map((item) => ({ name: item.name, price: servicePrice(item) })),
    ...supplier.packages.map((item) => ({ name: item.name, price: packagePrice(item) })),
  ].filter((item, index, all) => all.findIndex((other) => other.name === item.name) === index)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [messageToCopy, setMessageToCopy] = useState('')
  const [messengerUrl, setMessengerUrl] = useState('')
  const [spamBlocked, setSpamBlocked] = useState(false)
  // There is no Radix trigger (callers mount this when needed), so return focus to whatever opened it.
  const [opener] = useState(() => document.activeElement as HTMLElement | null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const popup = window.open('about:blank', '_blank')
    if (popup) popup.opener = null

    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    try {
      const result = await submitPublicInquiry(supplier.slug, {
        contact_name: value('contact_name'),
        ...(value('contact_email') ? { contact_email: value('contact_email') } : {}),
        ...(value('contact_mobile') ? { contact_mobile: value('contact_mobile') } : {}),
        preferred_contact_method: 'messenger',
        ...(value('event_type') ? { event_type: value('event_type') } : {}),
        ...(value('event_date') ? { event_date: value('event_date') } : {}),
        ...(value('location') ? { location: value('location') } : {}),
        ...(value('guest_count') ? { guest_count: Number(value('guest_count')) } : {}),
        ...(value('budget') ? { budget: Number(value('budget')) } : {}),
        ...(value('interest') ? { interest: value('interest') } : {}),
        ...(value('message') ? { message: value('message') } : {}),
        consent: true,
      })

      if (result.spam_flagged) {
        popup?.close()
        setSpamBlocked(true)
        return
      }

      const formatted = buildInquiryMessage({
        supplierName: result.supplier_name,
        reference: result.id.toUpperCase(),
        contactName: value('contact_name'),
        email: value('contact_email'),
        mobile: value('contact_mobile'),
        interest: value('interest'),
        eventType: supplier.event_types.find((item) => item.slug === value('event_type'))?.name ?? value('event_type'),
        eventDate: value('event_date'),
        location: supplier.service_areas.find((item) => item.slug === value('location'))?.name ?? value('location'),
        guests: value('guest_count'),
        budget: value('budget'),
        message: value('message'),
      })
      const messengerLink = messengerLinkWithText(result.messenger_url, formatted)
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
        void recordContactClick(supplier.slug)
      }
    } catch (cause) {
      popup?.close()
      setError(cause instanceof Error ? cause.message : 'We could not save your inquiry. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function copyAgain() {
    try {
      await navigator.clipboard.writeText(messageToCopy)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  // Radix Dialog: focus trap, Escape, initial focus and focus return (WCAG 2.2 AA); a full-screen sheet below sm.
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          opener?.focus()
        }}
        className="inset-0 block h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-none bg-background p-5 text-base text-foreground shadow-xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <DialogTitle className="text-xl leading-tight font-semibold">Message {supplier.name}</DialogTitle>
            <DialogDescription className="mt-1">Share your event details. We will save your inquiry and prepare a message for Messenger.</DialogDescription>
          </div>
          <button type="button" onClick={onClose} className="min-h-11 min-w-11 rounded-md px-3 text-sm text-muted-foreground hover:bg-muted">Close</button>
        </div>

        {spamBlocked ? (
          <div className="mt-6 rounded-lg border border-border bg-muted/40 p-4">
            <h3 className="font-semibold">Message blocked by spam protection</h3>
            <p className="mt-2 text-sm text-muted-foreground">Your inquiry was saved but was not forwarded to the supplier because it triggered automated spam screening. Remove repeated text or links, then submit a revised message.</p>
            <button type="button" onClick={onClose} className="mt-4 min-h-11 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground">Done</button>
          </div>
        ) : messengerUrl ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-border bg-muted/40 p-4">
              <h3 className="font-semibold">Your inquiry has been saved</h3>
              <p className="mt-2 text-sm text-muted-foreground">{copied ? 'Messenger opened in a new tab with your message filled in. If the message box is empty, paste it: it is already copied.' : 'Open Messenger. If the message box is empty, copy the message below and paste it.'} You still need to tap Send in Messenger.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={copyAgain} className="min-h-11 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">{copied ? 'Copy again' : 'Copy message'}</button>
                <a href={messengerUrl} target="_blank" rel="noreferrer" onClick={() => void recordContactClick(supplier.slug)} className="inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-medium">Open Messenger</a>
              </div>
            </div>
            <label className={labelClass}>Prepared message <textarea readOnly value={messageToCopy} className={fieldClass + ' min-h-40'} onFocus={(event) => event.currentTarget.select()} /></label>
            <button type="button" onClick={onClose} className="min-h-11 rounded-md px-4 text-sm text-muted-foreground hover:bg-muted">Close</button>
          </div>
        ) : (
          <form key={me?.id ?? 'guest'} onSubmit={submit} className="mt-6 grid gap-4">
            {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>Your name *
                <input name="contact_name" required minLength={2} maxLength={150} autoComplete="name" defaultValue={me?.name ?? ''} className={fieldClass} />
              </label>
              <label className={labelClass}>Email (optional)
                <input name="contact_email" type="email" maxLength={255} autoComplete="email" defaultValue={me?.email ?? ''} className={fieldClass} />
              </label>
              <label className={labelClass}>Mobile number (optional)
                <input name="contact_mobile" type="tel" maxLength={20} autoComplete="tel" defaultValue={me?.mobile_number ?? ''} className={fieldClass} />
              </label>
              <label className={labelClass}>Event type
                <select name="event_type" defaultValue="" className={fieldClass}>
                  <option value="">Select event type</option>
                  {supplier.event_types.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
              </label>
              <label className={labelClass}>Event date
                <input name="event_date" type="date" min={minimumEventDate} className={fieldClass} />
              </label>
              <label className={labelClass}>Event location
                <select name="location" defaultValue="" className={fieldClass}>
                  <option value="">Select location</option>
                  {supplier.service_areas.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
                </select>
              </label>
              <label className={labelClass}>Estimated guests
                <input name="guest_count" type="number" min="1" max="65535" className={fieldClass} />
              </label>
              <label className={labelClass}>Estimated budget (PHP)
                <input name="budget" type="number" min="0" step="0.01" className={fieldClass} />
              </label>
            </div>
            {offers.length > 0 && (
              <label className={labelClass}>Service or package (optional)
                <select name="interest" defaultValue="" className={fieldClass}>
                  <option value="">Not sure yet</option>
                  {offers.map((item) => <option key={item.name} value={item.name}>{item.name} · {item.price}</option>)}
                </select>
              </label>
            )}
            <label className={labelClass}>Message (optional)
              <textarea name="message" maxLength={5000} rows={4} className={fieldClass} placeholder="Anything else the supplier should know…" />
            </label>
            {supplier.inquiry_consent ? (
              <label className="flex items-start gap-3 text-sm text-muted-foreground">
                <input name="consent" type="checkbox" required className="mt-1 size-4 accent-primary" />
                <span>{supplier.inquiry_consent.replaceAll('{supplier_name}', supplier.name)}</span>
              </label>
            ) : <p role="alert" className="text-sm text-destructive">Inquiries are temporarily unavailable. Please try again later.</p>}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              <button type="button" onClick={onClose} className="min-h-11 rounded-md px-4 text-sm">Cancel</button>
              <button type="submit" disabled={busy || !supplier.inquiry_consent} className="min-h-11 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-60">{busy ? 'Saving inquiry…' : 'Save and open Messenger'}</button>
            </div>
            <p className="text-xs text-muted-foreground">No customer email verification is required. Messenger opens with your message filled in; nothing is sent until you tap Send.</p>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
