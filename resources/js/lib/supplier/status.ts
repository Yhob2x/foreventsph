import type { Business } from '@/lib/supplier/api'

/** Publication status in the supplier's words (SupplierStatus.php). */
const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft — not visible to customers',
  pending_review: 'Waiting for review — not visible yet',
  published: 'Published',
  unpublished: 'Offline — not visible to customers',
  rejected: 'Changes needed — not visible to customers',
  suspended: 'Suspended — not visible to customers',
}

export const businessStatusLabel = (status: string) => STATUS_LABEL[status] ?? status

/** Next to the name and Facebook link of a verified business (SupplierVerificationService::recheckAfterEdit). */
export const recheckHint = (business: Business, field: string) => business.verification_status === 'verified'
  ? `Changing ${field} hides your Verified badge until an admin checks your business again. Until then you may get no new customer leads.` : ''

/** Statuses the supplier can submit for review from (SupplierVerificationService::submitForPublication). */
export const canSubmitForReview = (status: string) => status === 'draft' || status === 'rejected'

/** Before the first publication: no customer can see it or write to it yet. */
export const isStarting = (status: string) => canSubmitForReview(status) || status === 'pending_review'

/** Section of the edit dialog for each completeness item (ProfileCompleteness.php). */
export const EDIT_SECTION: Record<string, string> = {
  tagline: 'details',
  description: 'details',
  base_location: 'contact',
  contact: 'contact',
  categories: 'categories',
  service_areas: 'service-areas',
  event_types: 'event-types',
}

/** Where the supplier fixes a missing completeness item: a tab, or a section of the edit dialogs on the Work tab. */
export function missingItemTab({ categories }: Business, key: string) {
  const main = categories.find((category) => category.is_primary) ?? categories[0]
  if (key === 'attributes' && main) return `?edit=attributes-${main.slug}`
  if (key === 'logo') return '?edit=logo'
  if (key === 'photos') return '/photos'
  if (key === 'offerings') return '/services'
  return EDIT_SECTION[key] ? `?edit=${EDIT_SECTION[key]}` : ''
}

export type NextStep = { key: string; title: string; text: string; /** Tab of the supplier's own profile; none when the supplier can only wait. */ tab?: string }

const plural = (count: number, one: string, many: string) => `${count.toLocaleString('en-PH')} ${count === 1 ? one : many}`

/** What is missing and this member can add: the Facebook link is the owner's (BR-030). */
export const missingItems = ({ role, completeness }: Business) => completeness.missing.filter((item) => role === 'owner' || item.key !== 'contact')

/** What the supplier can do now, most urgent first. Built from recorded data only. Until it is submitted, everything about the profile is in the Go live card (PublishSteps). */
export function nextSteps(business: Business, counts: { inquiries: number; leads: number; photos: number; /** Older inquiries and leads with an unread message. */ inquiryMessages?: number; leadMessages?: number; /** Opened, but not marked as answered. */ inquiriesUnanswered?: number }): NextStep[] {
  // A suspended business cannot be edited or write to customers (BR-049), so no step would work. OfflineBanner says so, with the reason.
  if (business.status === 'suspended') return []
  const steps: NextStep[] = []
  if (counts.inquiries > 0) steps.push({ key: 'inquiries', title: plural(counts.inquiries, 'new inquiry', 'new inquiries'), text: 'Reply soon while the customer is still choosing.', tab: '/inquiries' })
  if (counts.inquiryMessages) steps.push({ key: 'inquiry-messages', title: `New messages on ${plural(counts.inquiryMessages, 'inquiry', 'inquiries')}`, text: 'A customer is waiting for your answer.', tab: '/inquiries' })
  // Answers in Messenger are not visible here, so this asks instead of blaming (BR-384).
  if (counts.inquiriesUnanswered) steps.push({ key: 'inquiries-unanswered', title: `${plural(counts.inquiriesUnanswered, 'inquiry', 'inquiries')} opened but not answered here`, text: 'Already answered in Messenger? Mark it as responded.', tab: '/inquiries' })
  if (counts.leads > 0) steps.push({ key: 'leads', title: plural(counts.leads, 'new lead', 'new leads'), text: 'Customers planning an event that fits your services.', tab: '/leads' })
  if (counts.leadMessages) steps.push({ key: 'lead-messages', title: `New messages on ${plural(counts.leadMessages, 'lead', 'leads')}`, text: 'A customer asked about your offer.', tab: '/leads' })

  // Only the owner can send evidence (SupplierVerificationService::submit), so an editor gets the news without a link.
  const owner = business.role === 'owner'
  // Before what can wait, and also while a refused profile is being corrected.
  if (['needs_info', 'rejected', 'revoked'].includes(business.verification_status)) steps.push({ key: 'verify', title: 'Your verification needs more proof', text: owner ? 'Read the feedback and send new evidence.' : 'Only the owner can send new evidence.', tab: owner ? '/verification' : undefined })

  if (canSubmitForReview(business.status)) return steps

  const { score } = business.completeness
  // Without any photo the step above already asks for them.
  const missing = missingItems(business).filter((item) => counts.photos > 0 || item.key !== 'photos')
  if (counts.photos === 0) steps.push({ key: 'photos', title: 'Add photos of your work', text: 'Customers choose suppliers by their photos.', tab: '/photos' })
  if (missing.length > 0) steps.push({
    key: 'profile', title: score < 100 ? `Complete your profile (${score}% done)` : missing[0].label, tab: missingItemTab(business, missing[0].key),
    // At 100% only details outside the score are left (ProfileCompleteness).
    text: score < 100 ? `Next: ${missing[0].label}.` : 'Optional. Your profile is complete; details help customers compare.',
  })

  if (business.status === 'pending_review') steps.push({ key: 'pending', title: 'Your profile is being reviewed', text: 'We check it before it is published, usually within one working day. You can keep editing.' })

  switch (business.verification_status) {
    case 'not_submitted': steps.push({ key: 'verify', title: 'Get the Verified badge', text: owner ? 'Send proof that your business is real. No government ID needed.' : 'Only the owner can send proof that your business is real.', tab: owner ? '/verification' : undefined }); break
    case 'pending': steps.push({ key: 'verify', title: 'Your verification is being reviewed', text: 'This usually takes up to three working days. You will see the decision in the Verification tab.' }); break
  }
  return steps
}
