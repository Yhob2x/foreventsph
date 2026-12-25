import { formatDate, formatDateTime } from '@/lib/admin/format'
import type { Plan, PlanDocument, PlanGuestReply, PlanMilestone, PlanPerson, PlanSummary, PlanSupplier, PlanSupplierStatus, milestoneKinds, paymentStatuses, runSheetStatuses, taskPriorities } from '@/lib/event-plans'
import { peso } from '@/lib/format/price'
import type { PublicSupplier } from '@/lib/public/discovery'

export const ROLE_LABEL: Record<PlanSummary['role'], string> = { owner: 'Owner', administrator: 'Can manage', editor: 'Can edit', viewer: 'Can view' }

/** The planners' own notes about a supplier. "Selected" never means booked. */
export const SUPPLIER_STATUS_LABEL: Record<PlanSupplierStatus, string> = {
  suggested: 'Suggested', shortlisted: 'Shortlisted', contacted: 'Contacted', quoted: 'Quoted', selected: 'Selected', rejected: 'Not choosing', unavailable: 'Unavailable',
}
export const NOT_A_BOOKING = 'These statuses are notes for the people in this plan. "Selected" does not book anyone: agree on the date, price and terms with the supplier directly.'
export const ASK_FIRST = 'Suggestions do not say whether a supplier is free on your date or what they charge. Ask them directly.'

export const KIND_LABEL: Record<(typeof milestoneKinds)[number], string> = { milestone: 'Milestone', supplier_deadline: 'Supplier deadline', payment: 'Payment', follow_up: 'Follow-up' }
export const PAYMENT_LABEL: Record<(typeof paymentStatuses)[number], string> = { unpaid: 'Not paid', partial: 'Partly paid', paid: 'Paid' }
export const REPLY_LABEL: Record<PlanGuestReply, string> = { not_invited: 'Not invited yet', invited: 'Invited, no answer', attending: 'Coming', maybe: 'Maybe', declined: 'Not coming' }
export const DOCUMENT_LABEL: Record<PlanDocument['category'], string> = { quotation: 'Quotation', contract: 'Contract', receipt: 'Receipt', venue: 'Venue', reference: 'Reference', other: 'Other' }
export const PRIORITY_LABEL: Record<(typeof taskPriorities)[number], string> = { low: 'Low', normal: 'Normal', high: 'High' }
export const RUN_STATUS_LABEL: Record<(typeof runSheetStatuses)[number], string> = { pending: 'Not started', in_progress: 'Happening now', done: 'Done' }
export const PUBLICATION_LABEL: Record<PlanSummary['publication']['state'], string> = { private: 'Private', unlisted: 'Shared by link', public: 'Public', hidden: 'Taken down by an admin' }

/** The supplier's own mark on an inquiry sent from this plan. */
export const inquiryLabel = (status: string) => ({ new: 'Sent', viewed: 'Seen by supplier', responded: 'Supplier marked as replied', closed: 'Closed' })[status] ?? 'Sent'

/** A plain date (YYYY-MM-DD) without a time zone shift. */
export const planDate = (date: string, style: 'long' | 'medium' = 'medium') => style === 'medium' ? formatDate(date) : new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date(`${date}T00:00:00`))
export const planTime = formatDateTime

/** "14:30" as "2:30 PM". */
export const clock = (time: string) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(`2000-01-01T${time}:00`))

/** What the plan knows about the inquiry to a supplier. */
export const inquiryLine = (row: PlanSupplier) => row.inquiry ? `Inquiry: ${inquiryLabel(row.inquiry.status)}, ${planDate(new Date(row.inquiry.sent_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }))}` : 'No inquiry sent yet'

/** "Packages from ₱15,000", as on the supplier's profile; the price itself is always the supplier's to confirm. */
export const startingPrice = (supplier: PublicSupplier) => {
  const amount = peso(supplier.min_package_price)
  return amount ? `Packages from ${amount}` : 'Price on request'
}

export function countdown(days: number | null): string {
  if (days === null) return 'No date yet'
  if (days === 0) return 'Today'
  const count = Math.abs(days).toLocaleString('en-PH')
  if (days < 0) return `${count} ${days === -1 ? 'day' : 'days'} ago`
  return `${count} ${days === 1 ? 'day' : 'days'} to go`
}

export const personName = (person: PlanPerson) => person.name ?? person.email ?? 'Someone who left'

/** Estimated until someone confirms it. */
export const certainty = (date: PlanMilestone) => date.is_confirmed ? 'Confirmed' : 'Estimated'

const LIST_NOUN: Record<string, string> = { tasks: 'the task', 'budget-items': 'the budget item', milestones: 'the date', 'run-sheet': 'the event day entry', payments: 'the payment', documents: 'the document', inspirations: 'the idea' }
const ACTIVITY: Record<string, string> = {
  'plan.created': 'made this plan', 'plan.copied': 'copied the shared plan', 'plan.updated': 'changed the plan details', 'plan.date_changed': 'changed the event date',
  'members.invited': 'invited someone', 'members.joined': 'joined the plan', 'members.organizer_added': 'started the event with', 'members.left': 'left the plan', 'members.removed': 'removed someone from the plan',
  'members.invite_cancelled': 'cancelled an invite', 'members.role_changed': 'changed what someone may do',
  'publication.submitted': 'sent the plan for review', 'publication.public': 'made the plan public', 'publication.unlisted': 'shared the plan by link', 'publication.unpublished': 'stopped sharing the plan',
  'guests.added': 'added guests', 'guests.removed': 'removed guests', 'guests.imported': 'imported guests', 'guests.cleared': 'deleted the guest list',
  'suppliers.added': 'added', 'suppliers.replaced': 'replaced a supplier with', 'suppliers.removed': 'removed', 'suppliers.updated': 'changed the notes on', 'suppliers.contacted': 'contacted',
}
const VERB: Record<string, string> = { added: 'added', updated: 'changed', completed: 'completed', reopened: 'reopened', removed: 'removed' }

/** One line of the activity list, for example: Ana completed the task "Order the cake". */
export function activityText({ action, subject, by }: Plan['activities'][number]): string {
  const who = by ?? 'Someone'
  const [group, verb] = action.split('.')
  const what = ACTIVITY[action]
    ?? (LIST_NOUN[group] && VERB[verb] ? `${VERB[verb]} ${group === 'inspirations' && !subject ? 'a photo' : LIST_NOUN[group]}` : undefined)
    ?? (group === 'suppliers' && verb in SUPPLIER_STATUS_LABEL ? `marked as ${SUPPLIER_STATUS_LABEL[verb as PlanSupplierStatus].toLowerCase()}:` : 'changed the plan')
  if (action === 'guests.imported' && subject) return `${who} imported ${subject} ${subject === '1' ? 'guest' : 'guests'}`
  return subject ? `${who} ${what} "${subject}"` : `${who} ${what}`
}

/** `ids` with one of them moved past its neighbour in `group`; the other places stay. */
export function moveInGroup(ids: string[], group: string[], id: string, delta: -1 | 1): string[] {
  const other = group[group.indexOf(id) + delta]
  if (!other) return ids
  return ids.map((entry) => (entry === id ? other : entry === other ? id : entry))
}

/** A place in the plan that is still empty, as one button or link. */
export const OPEN_TILE = 'flex min-h-12 items-center gap-3 rounded-lg border border-dashed border-input px-4 py-2 text-left text-sm font-semibold transition-colors duration-150 hover:border-brand hover:bg-brand-subtle'

/** One part of a bar; `color` is a background class. */
export type Part = { label: string; value: number; text: string; color: string }

/** Where the budget stands. Viewers get no costs from the server, so they see only what is planned. */
export function budgetParts({ budget, budget_total }: Plan, canEdit: boolean): Part[] {
  const [paid, due] = canEdit ? [Number(budget.paid_total ?? 0), Number(budget.to_pay ?? 0)] : [0, 0]
  const planned = Math.max(0, Number(budget.planned) - paid - due)
  const free = Math.max(0, Number(budget_total ?? 0) - paid - due - planned)
  const part = (label: string, value: number, color: string): Part => ({ label, value, text: peso(Math.round(value * 100) / 100)!, color })
  return [
    ...(canEdit ? [part('Paid', paid, 'bg-brand-hover'), part('Still to pay', due, 'bg-chart-3')] : []),
    part(canEdit ? 'Rest of what you planned' : 'Planned', planned, canEdit ? 'bg-brand-subtle inset-ring inset-ring-brand' : 'bg-brand'),
    ...(budget_total === null ? [] : [part('Not planned yet', free, 'bg-muted')]),
  ]
}

/** Replies in seats, from yes to no. */
export function guestParts(guests: Plan['guests']): Part[] {
  const part = (label: string, value: number, color: string): Part => ({ label, value, text: value.toLocaleString('en-PH'), color })
  return [
    part('Coming', guests.attending, 'bg-brand'), part('Maybe', guests.maybe, 'bg-chart-3'), part('No answer yet', guests.waiting, 'bg-skeleton'),
    part('Not invited yet', guests.not_invited, 'bg-muted'), part('Not coming', guests.declined, 'bg-chart-5'),
  ]
}
