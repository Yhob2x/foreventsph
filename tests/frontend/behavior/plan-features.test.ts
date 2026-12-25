import { describe, expect, it } from 'vitest'
import { planFeatures, planRows } from '@/lib/supplier/billing'

// Synthetic limits for tests only.
const base = { portfolio_photos: 12, service_areas: 1, analytics_level: 'basic', featured_eligible: false }

describe('planFeatures', () => {
  it('lists catalog item photos when the plan has them, and never the hidden team size', () => {
    expect(planFeatures({ ...base, catalog_photos: 10 })).toContain('Catalog item photos: 10')
    expect(planFeatures({ ...base, catalog_photos: null })).toContain('Catalog item photos: Unlimited')
    expect(planFeatures({ ...base, team_members: 5 }).join()).not.toMatch(/team/i)
  })

  it('leaves out a limit the plan has no value for', () => {
    const lines = planFeatures(base)
    expect(lines.some((line) => line.startsWith('Catalog item photos'))).toBe(false)
  })

  it('leaves out service areas: one province already covers all its towns', () => {
    expect(planRows(base).map((row) => row.label)).not.toContain('Service areas')
  })
})
