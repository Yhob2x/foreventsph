import { peso } from '@/lib/format/price'
import { clock } from '@/lib/format/time'

export type InquiryMessageInput = {
  supplierName: string
  reference: string
  contactName: string
  email?: string
  mobile?: string
  interest?: string
  eventType?: string
  eventDate?: string // yyyy-mm-dd
  eventTime?: string // hh:mm
  location?: string
  guests?: string
  budget?: string
  message?: string
}

function longDate(value: string) {
  const [y, m, d] = value.split('-').map(Number)
  if (!y || !m || !d) return value
  return new Intl.DateTimeFormat('en-PH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(y, m - 1, d))
}

/** "wedding", "corporate event", "event": the event type as people say it in a sentence. */
function eventNoun(type?: string) {
  const name = type?.trim().toLowerCase()
  if (!name || name === 'other') return 'event'
  return name === 'corporate' ? 'corporate event' : name
}

/** Polite, scannable Messenger text. Empty fields and sections are left out. */
export function buildInquiryMessage(input: InquiryMessageInput): string {
  const event = eventNoun(input.eventType)
  const opening = input.interest
    ? `I found your business on foreventsPh and I am interested in your "${input.interest}" offer${input.eventType ? ` for my ${event}` : ''}. May I ask about your availability and rates?`
    : `I found your business on foreventsPh and I am planning ${/^[aeiou]/.test(event) ? 'an' : 'a'} ${event}. May I ask about your availability and rates?`

  const section = (title: string, rows: [string, string | undefined | null][]) => {
    const filled = rows.filter((row): row is [string, string] => Boolean(row[1]))
    return filled.length ? ['', title, ...filled.map(([label, value]) => `• ${label}: ${value}`)] : []
  }

  return [
    `Hi ${input.supplierName}, good day!`,
    '',
    opening,
    ...section('Event details', [
      ['Event', input.eventType],
      ['Date', input.eventDate ? longDate(input.eventDate) : null],
      ['Start time', input.eventTime ? clock(input.eventTime) : null],
      ['Location', input.location],
      ['Estimated guests', input.guests],
      ['Budget', peso(input.budget)],
    ]),
    ...(input.message ? ['', 'Notes', input.message] : []),
    ...section('Contact details', [
      ['Name', input.contactName],
      ['Email', input.email],
      ['Mobile', input.mobile],
    ]),
    '',
    'Thank you, and I look forward to your reply.',
    input.contactName,
    '',
    `Ref: ${input.reference} (sent via foreventsPh)`,
  ].join('\n')
}
