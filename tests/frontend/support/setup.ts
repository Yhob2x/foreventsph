import { installBackToClose } from '@/hooks/use-back-to-close'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
})

// jsdom has no layout, so scrollIntoView is missing; the profile editor calls it.
Element.prototype.scrollIntoView = function scrollIntoView() {}

// jsdom lacks pointer capture; Radix Select (shadcn) calls these when it opens.
Element.prototype.hasPointerCapture = function hasPointerCapture() { return false }
Element.prototype.releasePointerCapture = function releasePointerCapture() {}

// Pages run against an in-memory Inertia (see inertia.tsx).
vi.mock('@inertiajs/react', () => import('./inertia'))

// "Best of foreventsPh" (WP-2.4) has no picks unless a test sets some, so other Home tests see only the feed.
vi.mock('@/lib/public/best-of', () => ({ getBestOf: vi.fn(async () => ({ data: [], meta: { next_cursor: null, per_page: 12 } })) }))

// Dashboard counters (WP-2.8): recording is a silent no-op and the dashboard sees no numbers unless a test sets some.
vi.mock('@/lib/public/supplier-activity', () => ({ recordProfileView: vi.fn(async () => {}), recordContactClick: vi.fn(async () => {}) }))
vi.mock('@/lib/supplier/stats-api', () => {
  const leads = { received: 0, viewed: 0, declined: 0, proposals_sent: 0, proposals_accepted: 0, contact_shares: 0 }
  const period = { profile_views: 0, photo_views: 0, contact_clicks: 0, inquiries: { total: 0, new: 0, viewed: 0, responded: 0, closed: 0 }, leads }
  return { getSupplierStats: vi.fn(async () => ({ days: 30, current: period, previous: period, saves: 0, appreciations: 0, response_rate: null })) }
})

installBackToClose()
