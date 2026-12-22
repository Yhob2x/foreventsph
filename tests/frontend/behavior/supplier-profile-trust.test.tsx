import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as discovery from '@/lib/public/discovery'
import type { PublicSupplier } from '@/lib/public/discovery'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn() }
})
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn() }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})

const supplier = discovery.supplierSchema.parse({
  slug: 'bloom-studio',
  name: 'Bloom Studio',
  years_in_business: 7,
  event_types: [{ slug: 'wedding', name: 'Weddings' }, { slug: 'debut', name: 'Debuts' }],
  portfolio: [{
    id: '01jfake0000000000000000099', caption: 'Garden', alt_text: 'Garden', image_url: 'https://example.test/a-large.webp',
    srcset: 'https://example.test/a-thumb.webp 400w, https://example.test/a-card.webp 800w, https://example.test/a-large.webp 1600w',
    width: 1600, height: 1200,
  }],
  contact: {},
}) as PublicSupplier

describe('public supplier profile trust signals and Share (WP-2.3a)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplier).mockResolvedValue(supplier)
  })
  afterEach(() => {
    Reflect.deleteProperty(navigator, 'share')
  })

  it('shows years in business and event types', async () => {
    renderRoute('/suppliers/bloom-studio')
    expect(await screen.findByText('7 years in business')).toBeInTheDocument()
    expect(screen.getByText('Events: Weddings · Debuts')).toBeInTheDocument()
  })

  it('work tiles carry a srcset and sizes', async () => {
    renderRoute('/suppliers/bloom-studio')
    const img = await screen.findByRole('img', { name: 'Garden' })
    expect(img.getAttribute('srcset')).toContain('a-thumb.webp 400w')
    expect(img).toHaveAttribute('sizes')
  })

  it('Share sends the preview page through the Web Share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Share' }))
    expect(share).toHaveBeenCalledWith({ title: 'Bloom Studio on foreventsPh', url: `${window.location.origin}/share/suppliers/bloom-studio` })
  })

  it('Share copies the link when Web Share is missing, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    renderRoute('/suppliers/bloom-studio')
    await userEvent.click(await screen.findByRole('button', { name: 'Share' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/suppliers/bloom-studio`))
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
  })
})
