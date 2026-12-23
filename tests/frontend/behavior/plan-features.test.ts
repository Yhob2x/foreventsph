import { describe, expect, it } from 'vitest'
import { planFeatures } from '@/lib/supplier/billing'

// Synthetic limits for tests only.
const base = { portfolio_photos: 12, service_areas: 1, analytics_level: 'basic', featured_eligible: false }

describe('planFeatures', () => {
  it('lists catalog item photos and team members when the plan has them', () => {
    expect(planFeatures({ ...base, catalog_photos: 10, team_members: 1 })).toEqual(expect.arrayContaining(['Catalog item photos: 10', 'Team members: 1']))
    expect(planFeatures({ ...base, catalog_photos: null, team_members: null })).toEqual(expect.arrayContaining(['Catalog item photos: Unlimited', 'Team members: Unlimited']))
  })

  it('leaves out a limit the plan has no value for', () => {
    const lines = planFeatures(base)
    expect(lines.some((line) => line.startsWith('Catalog item photos') || line.startsWith('Team members'))).toBe(false)
  })
})
