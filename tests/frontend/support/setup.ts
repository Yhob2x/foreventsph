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
