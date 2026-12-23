import { ChatIcon } from 'dafyn'
import { Button } from '@/components/ui/button'
import type { PublicSupplier } from '@/lib/public/discovery'

/** "https://www.facebook.com/example/" → "facebook.com/example". */
const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

export function ContactSection({ supplier, onMessage }: { supplier: PublicSupplier; onMessage?: () => void }) {
  const { contact } = supplier
  const link = (url: string | null | undefined) => url ? { text: shortUrl(url), href: url } : null
  const rows = ([
    ['Phone', contact.phone ? { text: contact.phone, href: `tel:${contact.phone.replace(/[^+\d]/g, '')}` } : null],
    ['Email', contact.email ? { text: contact.email, href: `mailto:${contact.email}` } : null],
    ['Facebook', link(contact.facebook)],
    ['Instagram', link(contact.instagram)],
    ['TikTok', link(contact.tiktok)],
    ['Website', link(contact.website)],
    ['Address', contact.address ? { text: contact.address, href: null } : null],
  ] as const).flatMap(([label, value]) => value ? [{ label, ...value }] : [])

  return (
    <div className="grid gap-8 rounded-lg bg-muted p-5 sm:p-8 md:grid-cols-2">
      <div>
        <p className="max-w-prose">
          {onMessage
            ? 'Share your event date, place and guests. We save your inquiry, then open Messenger with your message ready to send.'
            : 'Use the details here to ask about your event.'}
        </p>
        {onMessage && (
          <Button type="button" size="lg" className="mt-5 h-auto min-h-11 max-w-full py-2 whitespace-normal" onClick={onMessage}>
            <ChatIcon aria-hidden="true" /> Message {supplier.name}
          </Button>
        )}
      </div>
      {rows.length > 0 ? (
        <dl className="grid content-start text-sm">
          {rows.map((row) => (
            <div key={row.label} className="grid min-h-11 grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className="break-words">
                {row.href ? (
                  <a className="inline-flex min-h-11 max-w-full items-center break-all text-brand-strong hover:underline" href={row.href} {...(row.href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}>{row.text}</a>
                ) : row.text}
              </dd>
            </div>
          ))}
        </dl>
      ) : <p className="text-sm text-muted-foreground">No public contact details provided.</p>}
    </div>
  )
}
