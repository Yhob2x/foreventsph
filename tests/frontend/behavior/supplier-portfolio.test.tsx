import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as portfolioApi from '@/lib/supplier/portfolio-api'
import { createBusiness } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(), getEntitlements: vi.fn() }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return {
    ...actual,
    getPortfolio: vi.fn(),
    uploadPortfolioImage: vi.fn(),
    updatePortfolioItem: vi.fn(),
    deletePortfolioItem: vi.fn(),
    reorderPortfolio: vi.fn(),
  }
})

vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})

const auth = vi.mocked(authApi)
const supplier = vi.mocked(supplierApi)
const portfolio = vi.mocked(portfolioApi)
const businessId = '01jfake0000000000000000001'

const photo: portfolioApi.PortfolioItem = {
  id: '01jphoto0000000000000000001',
  caption: 'Garden wedding',
  alt_text: 'Wedding reception under a canopy',
  visibility: 'visible',
  moderation_status: 'approved',
  sort_order: 0,
  processing_status: 'ready',
  size_bytes: 1024 * 1024,
  image: {
    card: { disk: 'public', path: 'card.webp', url: '/storage/card.webp', width: 800, height: 600, mime_type: 'image/webp' },
  },
  created_at: null,
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(createMe())
  supplier.getBusiness.mockResolvedValue(createBusiness())
  supplier.getEntitlements.mockResolvedValue({
    plan: { code: 'free', name: 'Free' },
    limits: { service_areas: { max: 3, used: 1 }, portfolio_photos: { max: 6, used: 1 } },
    features: { analytics_level: 'basic', featured_eligible: false, inquiries_direct: true, leads_matching: false },
  })
  portfolio.getPortfolio.mockResolvedValue([photo])
  portfolio.uploadPortfolioImage.mockResolvedValue(photo)
  portfolio.updatePortfolioItem.mockResolvedValue(photo)
  portfolio.deletePortfolioItem.mockResolvedValue()
  portfolio.reorderPortfolio.mockResolvedValue()
})

describe('supplier portfolio', () => {
  it('shows image variants, processing state and portfolio usage', async () => {
    renderRoute('/supplier/test-supplier/photos')

    expect(await screen.findByRole('heading', { name: 'Manage photos' })).toBeInTheDocument()
    // Opens inside the profile under the Work tab, not on a separate page.
    expect(screen.getByRole('heading', { level: 1, name: 'Test Supplier' })).toBeInTheDocument()
    expect(await screen.findByAltText('Wedding reception under a canopy')).toBeInTheDocument()
    expect(screen.getByText((_, element) => element?.textContent === '1 of 6 photos used')).toBeInTheDocument()
    expect(screen.getByText(/Ready/)).toBeInTheDocument()
  })

  it('requires rights attestation before uploading a selected image', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/photos')

    const file = new File(['image'], 'wedding.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('Image files'), file)
    await user.click(screen.getByRole('button', { name: 'Upload photo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Confirm that you have the rights/)
    expect(portfolio.uploadPortfolioImage).not.toHaveBeenCalled()
  })

  it('uploads a selected image with caption, alt text and rights attestation', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/photos')

    const file = new File(['image'], 'wedding.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('Image files'), file)
    await user.type(screen.getByLabelText('Caption (optional)'), 'Garden wedding')
    await user.type(screen.getByLabelText('Alternative text (recommended)'), 'Wedding reception under a canopy')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Upload photo' }))

    await waitFor(() => expect(portfolio.uploadPortfolioImage).toHaveBeenCalledWith(
      businessId, file, 'Garden wedding', 'Wedding reception under a canopy', true,
    ))
  })
})
