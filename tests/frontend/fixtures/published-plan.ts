import type { PublishedPlan, PublishedPlanCard } from '@/lib/event-plans'
import { supplierSchema } from '@/lib/public/discovery'

/** Synthetic plan for tests only — not a real event or supplier. */
export function createPlanCard(overrides: Partial<PublishedPlanCard> = {}): PublishedPlanCard {
  return {
    slug: 'garden-wedding-abc123def456', title: 'Garden wedding', theme: 'Rustic', creator_name: 'Bea',
    event_type: { slug: 'wedding', name: 'Wedding' }, location: { slug: 'kabankalan-city', name: 'City of Kabankalan' },
    guest_count: 120, budget_total: '250000.00', currency: 'PHP', supplier_category_count: 2, copies: 3,
    is_listed: true, published_at: '2026-12-20T08:00:00+08:00', cover: null, ...overrides,
  }
}

export function createPublishedPlan(overrides: Partial<PublishedPlan> = {}): PublishedPlan {
  return {
    ...createPlanCard(),
    description: 'Simple and green.', style: 'Boho', setting: 'outdoor', colors: ['#aabbcc'],
    tasks: [
      { category: 'Venue', title: 'Book the venue', supplier_category: null, days_before: 270 },
      { category: 'Venue', title: 'Visit the venue', supplier_category: null, days_before: null },
    ],
    milestones: [{ kind: 'milestone', title: 'Wedding day', days_before: 0 }],
    run_sheet: [{ starts_at: '14:00', is_next_day: false, title: 'Ceremony' }],
    budget_items: [{ name: 'Catering', supplier_category: null, planned_amount: '90000.00' }],
    suppliers: [
      { category: { slug: 'catering', name: 'Catering' }, available: true, supplier: supplierSchema.parse({ slug: 'bloom-studio', name: 'Bloom Studio', portfolio: [], contact: {} }) },
      { category: { slug: 'photography', name: 'Photography' }, available: false, supplier: null },
    ],
    inspirations: [{ title: 'Long table', group: 'Reception', photo: { id: 'p1', url: 'https://example.test/a.webp', srcset: null, alt_text: 'Long table outdoors', caption: null, supplier: { slug: 'bloom-studio', name: 'Bloom Studio' } } }],
    ...overrides,
  }
}
