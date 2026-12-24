import type { MyProposal } from '@/lib/public/proposals'

/** What the supplier says about the event date; only their word, so the customer asks again before they agree. */
export const AVAILABILITY_LABEL = { available: 'They say yes', needs_confirmation: 'They still need to check', unknown: 'Not stated' } as const
/** Customer-facing proposal states (WP-3.3). Never "booked" (UI_UX §16). */
export const MY_PROPOSAL_STATUS: Record<MyProposal['status'], string> = {
  sent: 'New',
  viewed: 'Viewed',
  accepted: 'Accepted',
  declined: 'Declined',
  expired: 'Expired',
  withdrawn: 'Withdrawn by supplier',
}
