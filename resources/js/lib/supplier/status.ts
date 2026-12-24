import type { Business } from '@/lib/supplier/api'

/** Publication status in the supplier's words (SupplierStatus.php). */
const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft — not visible to customers',
  pending_review: 'Waiting for review — not visible yet',
  published: 'Published',
  unpublished: 'Unpublished — not visible to customers',
  rejected: 'Changes needed — not visible to customers',
  suspended: 'Suspended — not visible to customers',
}

export const businessStatusLabel = (status: string) => STATUS_LABEL[status] ?? status

/** Next to the name and Facebook Page of a verified business (SupplierVerificationService::recheckAfterEdit). */
export const recheckHint = (business: Business, field: string) => business.verification_status === 'verified'
  ? `Changing ${field} hides your Verified badge until an admin checks your business again. Until then you may get no new customer leads.` : ''

/** Statuses the supplier can submit for review from (SupplierVerificationService::submitForPublication). */
export const canSubmitForReview = (status: string) => status === 'draft' || status === 'rejected'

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

/** Where the supplier fixes a missing completeness item: a tab, the edit dialog, or the Work tab (logo). */
export function missingItemTab(key: string) {
  if (key === 'photos') return '/photos'
  if (key === 'offerings') return '/services'
  return EDIT_SECTION[key] ? `?edit=${EDIT_SECTION[key]}` : ''
}

export type NextStep = { key: string; title: string; text: string; /** Tab of the supplier's own profile; none when the supplier can only wait. */ tab?: string }

const plural = (count: number, one: string, many: string) => `${count.toLocaleString('en-PH')} ${count === 1 ? one : many}`

/** What is missing and this member can add: the Facebook Page is the owner's (BR-030). */
export const missingItems = ({ role, completeness }: Business) => completeness.missing.filter((item) => role === 'owner' || item.key !== 'contact')

/** What the supplier can do now, most urgent first. Built from recorded data only. Submitting a draft is the dashboard's Go live card. */
export function nextSteps(business: Business, counts: { inquiries: number; leads: number; photos: number }): NextStep[] {
  const steps: NextStep[] = []
  if (counts.inquiries > 0) steps.push({ key: 'inquiries', title: plural(counts.inquiries, 'new inquiry', 'new inquiries'), text: 'Reply soon while the customer is still choosing.', tab: '/inquiries' })
  if (counts.leads > 0) steps.push({ key: 'leads', title: plural(counts.leads, 'new lead', 'new leads'), text: 'Customers planning an event that fits your services.', tab: '/leads' })
  // A suspended business cannot be edited (BR-049), so no other step would work.
  // The dashboard shows a decision with its reason above these steps; older ones have none.
  const explained = business.decisions.some((decision) => decision.type === `business_${business.status}`)
  if (business.status === 'suspended') return explained ? steps : [{ key: 'suspended', title: 'Your business is suspended', text: 'Customers cannot see it and it cannot be edited. Contact foreventsPh support.' }, ...steps]

  const { score } = business.completeness
  const missing = missingItems(business)
  if (counts.photos === 0) steps.push({ key: 'photos', title: 'Add photos of your work', text: 'Customers choose suppliers by their photos.', tab: '/photos' })
  if (missing.length > 0) steps.push({ key: 'profile', title: `Complete your profile (${score}% done)`, text: `Next: ${missing[0].label}.`, tab: missingItemTab(missing[0].key) })

  if (business.status === 'pending_review') steps.push({ key: 'pending', title: 'Your profile is being reviewed', text: 'An admin checks it before it is published. You can keep editing.' })
  if (business.status === 'unpublished' && !explained) steps.push({ key: 'publish', title: 'Your profile is offline', text: 'foreventsPh took it offline. Only an admin can publish it again; contact foreventsPh support.' })

  // Only the owner can send evidence (SupplierVerificationService::submit), so an editor gets the news without a link.
  const owner = business.role === 'owner'
  switch (business.verification_status) {
    case 'not_submitted': steps.push({ key: 'verify', title: 'Get the Verified badge', text: owner ? 'Send proof that your business is real. No government ID needed.' : 'Only the owner can send proof that your business is real.', tab: owner ? '/verification' : undefined }); break
    case 'pending': steps.push({ key: 'verify', title: 'Your verification is being reviewed', text: 'You will see the decision in the Verification tab.' }); break
    case 'needs_info': case 'rejected': case 'revoked': steps.push({ key: 'verify', title: 'Your verification needs more proof', text: owner ? 'Read the feedback and send new evidence.' : 'Only the owner can send new evidence.', tab: owner ? '/verification' : undefined }); break
  }
  return steps
}
