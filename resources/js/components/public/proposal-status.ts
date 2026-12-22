import type { MyProposal } from '@/lib/public/proposals'

/** Customer-facing proposal states (WP-3.3). Never "booked" (UI_UX §16). */
export const MY_PROPOSAL_STATUS: Record<MyProposal['status'], string> = {
  sent: 'New',
  viewed: 'Viewed',
  declined: 'Declined',
  expired: 'Expired',
  withdrawn: 'Withdrawn by supplier',
}
