import { describe, expect, it } from 'vitest'
import { annualOffer, planFeatures, planRows, type PlanOffer } from '@/lib/supplier/billing'

// Synthetic limits for tests only.
const base = { portfolio_photos: 12, service_areas: 1, analytics_level: 'basic', featured_eligible: false }

describe('planFeatures', () => {
  it('lists catalog item photos when the plan has them, and never the hidden team size', () => {
    expect(planFeatures({ ...base, catalog_photos: 10 })).toContain('Photos in albums linked to a service: 10')
    expect(planFeatures({ ...base, catalog_photos: null })).toContain('Photos in albums linked to a service: Unlimited')
    expect(planFeatures({ ...base, team_members: 5 }).join()).not.toMatch(/team/i)
  })

  it('leaves out a limit the plan has no value for', () => {
    const lines = planFeatures(base)
    expect(lines.some((line) => line.startsWith('Photos in albums linked to a service'))).toBe(false)
  })

  it('leaves out service areas: one province already covers all its towns', () => {
    expect(planRows(base).map((row) => row.label)).not.toContain('Service areas')
  })
})

describe('annualOffer', () => {
  const plan = (price_monthly: string, price_annual: string | null) => ({ price_monthly, price_annual }) as PlanOffer

  it('says "months free" only when it is exact, and never rounds the day down', () => {
    expect(annualOffer(plan('399.00', '3990.00'))).toEqual({ price: '₱3,990', twelveMonths: '₱4,788', saving: '2 months free', perDay: '₱11' })
    expect(annualOffer(plan('399.00', '4000.00'))?.saving).toBe('save ₱788')
  })

  it('is nothing without a yearly price or when a year costs no less', () => {
    expect(annualOffer(plan('399.00', null))).toBeNull()
    expect(annualOffer(plan('399.00', '4788.00'))).toBeNull()
    expect(annualOffer(plan('0.00', '0.00'))).toBeNull()
  })
})

describe('the Pro tools (WP-4.8)', () => {
  it('names them only when the answer has them, in the group they belong to', () => {
    expect(planFeatures(base).join()).not.toMatch(/Saved replies|Quotations/)
    const rows = planRows({ ...base, saved_replies: true, quotations: false })
    expect(rows).toContainEqual({ group: 'save_time', label: 'Saved replies', value: true })
    expect(rows).toContainEqual({ group: 'look_professional', label: 'Quotations with your logo', value: false })
  })
})
