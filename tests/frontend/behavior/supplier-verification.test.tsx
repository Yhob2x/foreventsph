import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as verificationApi from '@/lib/supplier/verification-api'
import * as adminApi from '@/lib/admin/review-api'
import { createBusiness } from '../fixtures/business'
import * as supplierApi from '@/lib/supplier/api'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(async () => (await import('../fixtures/business')).createBusiness()), getEntitlements: vi.fn(async () => (await import('../fixtures/business')).createEntitlements()) }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []) }
})
vi.mock('@/lib/supplier/verification-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/verification-api')>()
  return { ...actual, getSupplierVerification: vi.fn(), submitSupplierVerification: vi.fn(), submitBusinessForReview: vi.fn() }
})
vi.mock('@/lib/admin/review-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/admin/review-api')>()
  return { ...actual, listVerifications: vi.fn(), getVerification: vi.fn(), decideVerification: vi.fn(), deleteVerificationEvidence: vi.fn() }
})

const auth = vi.mocked(authApi)
const supplierVerification = vi.mocked(verificationApi)
const admin = vi.mocked(adminApi)
const businessId = '01jfake0000000000000000001'

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(createMe())
  vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness())
  supplierVerification.getSupplierVerification.mockResolvedValue({ status: 'not_submitted', latest: null })
  supplierVerification.submitSupplierVerification.mockResolvedValue({
    id: '01jverification0000000000001', status: 'pending', supplier_note: null, decision_reason: null,
    submitted_at: null, reviewed_at: null, evidence: [],
  })
  supplierVerification.submitBusinessForReview.mockResolvedValue({ id: businessId, status: 'pending_review', submitted_at: null })
  admin.listVerifications.mockResolvedValue({ data: [{
    id: '01jverification0000000000001', status: 'pending', submitted_at: null, evidence_count: 1,
    supplier: { id: businessId, name: 'Test Supplier', slug: 'test-supplier', publication_status: 'draft', verification_status: 'pending' },
  }], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
  admin.getVerification.mockResolvedValue({
    id: '01jverification0000000000001', status: 'pending', supplier_note: 'We operate locally.',
    decision_reason: null, submitted_at: null, reviewed_at: null,
    supplier: { id: businessId, name: 'Test Supplier', slug: 'test-supplier', status: 'draft' },
    evidence: [{ id: '01jevidence00000000000000001', type: 'business_page', url: 'https://example.test/business', note: 'Our page', file_name: null, mime_type: null, size_bytes: null, download_url: null }],
  })
  admin.decideVerification.mockResolvedValue({
    id: '01jverification0000000000001', status: 'verified', supplier_note: null, decision_reason: null,
    submitted_at: null, reviewed_at: null, supplier: { id: businessId, name: 'Test Supplier', slug: 'test-supplier', status: 'draft' }, evidence: [],
  })
})

describe('supplier business verification', () => {
  it('never shows a wrong status when it cannot load', async () => {
    supplierVerification.getSupplierVerification.mockRejectedValue(new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/supplier/test-supplier/verification')
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText(/not submitted/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit for verification' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit for review' })).toBeInTheDocument()
  })

  it('explains that government ID is not required and accepts business evidence', async () => {
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/verification')

    expect(await screen.findByRole('heading', { name: 'Review and verification' })).toBeInTheDocument()
    expect(await screen.findByText(/Government ID is not required/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Or evidence link (HTTPS)'), 'https://example.test/business')
    await user.click(screen.getByRole('button', { name: 'Submit for verification' }))

    await waitFor(() => expect(supplierVerification.submitSupplierVerification).toHaveBeenCalledWith(
      businessId, '', [{ type: 'business_document', file: null, url: 'https://example.test/business', note: '' }],
    ))
  })

  it('names a file that is too large or of another type and keeps it out', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderRoute('/supplier/test-supplier/verification')
    const input = await screen.findByLabelText(/Upload file/)
    const large = new File(['x'], 'permit.pdf', { type: 'application/pdf' })
    Object.defineProperty(large, 'size', { value: 11 * 1024 * 1024 })
    await user.upload(input, large)
    expect(screen.getByRole('alert')).toHaveTextContent('Not added: permit.pdf. Choose a PDF, JPG, PNG or WebP file of 10 MB or smaller.')
    await user.upload(input, new File(['x'], 'notes.docx', { type: 'application/msword' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Not added: notes.docx.')
    await user.upload(input, new File(['x'], 'permit-small.pdf', { type: 'application/pdf' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText(/permit-small\.pdf/)).toBeInTheDocument()
  })

  it('shows an editor the status and dates, but no form or submit button', async () => {
    const editor = createMe()
    auth.fetchMe.mockResolvedValue({ ...editor, suppliers: [{ ...editor.suppliers[0], role: 'editor' }] })
    vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness({ role: 'editor' }))
    supplierVerification.getSupplierVerification.mockResolvedValue({ status: 'needs_info', latest: {
      id: '01jverification0000000000001', status: 'needs_info', supplier_note: null, decision_reason: 'Send a clearer photo.',
      submitted_at: '2026-12-20T17:00:00+00:00', reviewed_at: null, evidence: [],
    } })
    renderRoute('/supplier/test-supplier/verification')

    expect(await screen.findByText('Only the owner can submit business evidence.')).toBeInTheDocument()
    expect(screen.getByText('Needs more information')).toBeInTheDocument()
    expect(screen.getByText('Admin feedback: Send a clearer photo.')).toBeInTheDocument()
    // 01:00 on the 21st in Manila.
    expect(screen.getByText('Submitted December 21, 2026')).toBeInTheDocument()
    expect(await screen.findByText('Only the owner can submit this business for review.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Submit for/ })).not.toBeInTheDocument()
  })

  it('links to what is missing before a profile can be submitted', async () => {
    renderRoute('/supplier/test-supplier/verification')

    expect(await screen.findByRole('link', { name: /Add your Facebook Page/ })).toHaveAttribute('href', '/supplier/test-supplier?edit=contact')
    expect(screen.getByRole('link', { name: 'Choose a category' })).toHaveAttribute('href', '/supplier/test-supplier?edit=categories')
    expect(screen.getByRole('button', { name: 'Submit for review' })).toBeDisabled()
  })

  it('allows a business to enter the publication queue independently of verification', async () => {
    vi.mocked(supplierApi.getBusiness).mockResolvedValue(createBusiness({
      facebook_url: 'https://facebook.com/testpage',
      categories: [{ slug: 'catering', name: 'Catering', is_primary: true, is_active: true, presentation: 'menu' }],
      service_areas: [{ slug: 'kabankalan-city', name: 'Kabankalan City', type: 'city', province: 'Negros Occidental', is_active: true }],
    }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/verification')

    await user.click(await screen.findByRole('button', { name: 'Submit for review' }))
    await waitFor(() => expect(supplierVerification.submitBusinessForReview).toHaveBeenCalledWith(businessId))
  })
})

describe('admin verification review', () => {
  it('shows submitted evidence and lets an admin approve it', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
    renderRoute('/admin/verifications')

    await user.click(await screen.findByRole('button', { name: /Test Supplier/ }))
    expect(await screen.findByText('https://example.test/business')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Approve verification' }))

    await waitFor(() => expect(admin.decideVerification).toHaveBeenCalledWith('01jverification0000000000001', 'approve', undefined))
  })
})
