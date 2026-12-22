import type { SupplierProposal } from '@/lib/supplier/api'

/** Supplier-side proposal badges (WP-3.3). */
export const PROPOSAL_STATUS_LABEL: Record<SupplierProposal['status'], string> = {
  draft: 'Draft proposal',
  sent: 'Proposal sent',
  viewed: 'Proposal viewed',
  accepted: 'Proposal accepted',
  declined: 'Proposal declined',
  expired: 'Proposal expired',
  withdrawn: 'Proposal withdrawn',
}

/** "12.5" → 1250 hundredths; NaN when not a non-negative amount with at most 2 decimals. */
function hundredths(value: string): number {
  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(value.trim())
  if (!match || (match[1] === '' && !match[2])) return Number.NaN
  return Number(match[1] || '0') * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

/** Same rounding as the server (half-up to centavos). Display only: the server's total is authoritative (BR-183). */
export function lineCents(item: { quantity: string; unit_price: string }): number {
  const quantity = hundredths(item.quantity)
  const price = hundredths(item.unit_price)
  return Number.isNaN(quantity) || Number.isNaN(price) ? 0 : Math.floor((quantity * price + 50) / 100)
}
