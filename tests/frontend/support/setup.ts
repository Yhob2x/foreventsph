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
