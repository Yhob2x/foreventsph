import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as verificationApi from '@/lib/supplier/verification-api'
import { businessStatusLabel, nextSteps } from '@/lib/supplier/status'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(), resendVerificationEmail: vi.fn() }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getBusiness: vi.fn(), getEntitlements: vi.fn(), replaceSelection: vi.fn(), updateBusiness: vi.fn(), getInquiries: vi.fn(), getLeads: vi.fn(),
}))
vi.mock('@/lib/supplier/verification-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/verification-api')>()), submitBusinessForReview: vi.fn(async () => ({ id: 'x', status: 'pending_review', submitted_at: null })),
}))
vi.mock('@/lib/supplier/stats-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/stats-api')>()), getSupplierStats: vi.fn(async () => { throw new Error('not needed here') }),
}))
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()), getPortfolio: vi.fn(async () => []),
}))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listEventTypes: vi.fn(async () => []),
  listCategories: vi.fn(async () => [{ slug: 'catering', name: 'Catering' }]),
  listLocations: vi.fn(async () => [{ slug: 'kabankalan-city', name: 'Kabankalan City', type: 'city', parent: null }]),
}))

const api = vi.mocked(supplierApi)
const page = (total: number) => ({ data: [], meta: { current_page: 1, last_page: 1, per_page: 20, total } })
const done = { score: 100, missing: [] }
const none = { inquiries: 0, leads: 0, photos: 3 }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: true }))
  api.getBusiness.mockResolvedValue(createBusiness())
  api.getEntitlements.mockResolvedValue(createEntitlements(3, 1))
  api.getInquiries.mockResolvedValue(page(2))
  api.getLeads.mockResolvedValue(page(0))
})

describe('supplier next steps', () => {
  it('puts waiting customers first, then the profile, and shows the plan limits', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ status: 'published' }))
    renderRoute('/supplier/test-supplier/dashboard')
    const section = await screen.findByRole('region', { name: "What's next" })
    const links = await within(section).findAllByRole('link')
    expect(links[0]).toHaveTextContent('2 new inquiries')
    expect(links[0]).toHaveAttribute('href', '/supplier/test-supplier/inquiries')
    expect(within(section).getByText('Complete your profile (0% done)')).toBeInTheDocument()
    expect(api.getInquiries).toHaveBeenCalledWith('01jfake0000000000000000001', { status: 'new' })

    const plan = screen.getByRole('region', { name: 'Free plan' })
    expect(within(plan).getByText('0 of 6 used')).toBeInTheDocument()
    expect(within(plan).getByText('1 of 3 used')).toBeInTheDocument()
    // The floating checklist would cover the tools on a work tab.
    expect(screen.queryByRole('button', { name: 'Hide checklist' })).not.toBeInTheDocument()
  })

  it('an unread message on an older inquiry or lead is a next step too', () => {
    const steps = nextSteps(createBusiness({ status: 'published', verification_status: 'verified', completeness: done }), { ...none, inquiryMessages: 2, leadMessages: 1 })
    expect(steps.map(({ title, tab }) => [title, tab])).toEqual([['New messages on 2 inquiries', '/inquiries'], ['New messages on 1 lead', '/leads']])
  })

  it('shows the publish card on the dashboard of a draft business, and not the same step twice', async () => {
    renderRoute('/supplier/test-supplier/dashboard')
    expect(await screen.findAllByRole('region', { name: 'Go live' })).toHaveLength(1)
  })

  it('keeps every step of a profile that is not online in the Go live card, and lists only waiting customers beside it', () => {
    for (const status of ['draft', 'rejected']) {
      expect(nextSteps(createBusiness({ status }), { ...none, photos: 0 })).toEqual([])
      expect(nextSteps(createBusiness({ status }), { ...none, inquiries: 1 }).map((step) => step.key)).toEqual(['inquiries'])
    }
  })

  it('asks for photos once', () => {
    const missing = [{ key: 'photos', label: 'Add at least 3 photos to your portfolio' }, { key: 'logo', label: 'Add your logo' }]
    const steps = nextSteps(createBusiness({ status: 'published', verification_status: 'verified', completeness: { score: 60, missing } }), { ...none, photos: 0 })
    expect(steps.map((step) => step.text)).toEqual(['Customers choose suppliers by their photos.', 'Next: Add your logo.'])
  })

  it('tells an editor what only the owner can do, without a link to a form they cannot send', () => {
    const verify = (verification_status: string) => nextSteps(createBusiness({ role: 'editor', status: 'published', verification_status, completeness: done }), none)
    expect(verify('not_submitted')).toEqual([{ key: 'verify', title: 'Get the Verified badge', text: 'Only the owner can send proof that your business is real.', tab: undefined }])
    expect(verify('rejected')[0]).toMatchObject({ text: 'Only the owner can send new evidence.', tab: undefined })
  })

  it('has nothing to do for a complete, published and verified business', () => {
    expect(nextSteps(createBusiness({ status: 'published', verification_status: 'verified', completeness: done }), none)).toEqual([])
  })

  it('gives a suspended business no steps, because it cannot change anything', () => {
    expect(nextSteps(createBusiness({ status: 'suspended' }), { ...none, photos: 0 })).toEqual([])
  })

  it('calls what is left at 100% optional, not unfinished', () => {
    const steps = nextSteps(createBusiness({ status: 'published', verification_status: 'verified', completeness: { score: 100, missing: [{ key: 'attributes', label: 'Add details for Catering' }] } }), none)
    expect(steps).toHaveLength(1)
    expect(steps[0]).toMatchObject({ title: 'Add details for Catering', text: expect.stringMatching(/^Optional\. Your profile is complete/) })
  })

  it('tells a waiting supplier to wait instead of submitting again', () => {
    const steps = nextSteps(createBusiness({ status: 'pending_review', verification_status: 'pending', completeness: done }), none)
    expect(steps.map((step) => [step.key, step.tab])).toEqual([['pending', undefined], ['verify', undefined]])
  })

  it.each(['pending_review', 'rejected', 'suspended', 'unpublished'])('never calls a %s business a draft', (status) => {
    expect(businessStatusLabel(status)).not.toMatch(/Draft|_/)
  })

  it('does not send an editor to add the Facebook link', () => {
    const missing = [{ key: 'contact', label: 'Add your Facebook link' }, { key: 'logo', label: 'Add your logo' }]
    const next = (role: 'owner' | 'editor', items = missing) => nextSteps(createBusiness({ status: 'published', role, completeness: { score: 90, missing: items } }), none).find((step) => step.key === 'profile')?.text
    expect(next('owner')).toBe('Next: Add your Facebook link.')
    expect(next('editor')).toBe('Next: Add your logo.')
    expect(next('editor', missing.slice(0, 1))).toBeUndefined()
  })

  it('points a missing photos or offering item to its tab, and leaves submitting to the Go live card', () => {
    const steps = nextSteps(createBusiness({ status: 'published', completeness: { score: 60, missing: [{ key: 'photos', label: 'Add at least 3 photos to your portfolio' }] } }), none)
    expect(steps.find((step) => step.key === 'profile')?.tab).toBe('/photos')
    expect(steps.map((step) => step.key)).not.toContain('publish')
    expect(nextSteps(createBusiness({ status: 'published', completeness: { score: 90, missing: [{ key: 'offerings', label: 'Add at least one service or package' }] } }), none)
      .find((step) => step.key === 'profile')?.tab).toBe('/services')
  })
})

const ready = {
  facebook_url: 'https://facebook.com/testpage',
  categories: [{ slug: 'catering', name: 'Catering', is_primary: true, is_active: true, presentation: 'menu' as const }],
  service_areas: [{ slug: 'kabankalan-city', name: 'Kabankalan City', type: 'city', province: 'Negros Occidental', is_active: true }],
}

describe('go live card', () => {
  it('submits a ready draft for review from the dashboard, apart from the Verified badge', async () => {
    api.getBusiness.mockResolvedValue(createBusiness(ready))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/dashboard')
    const card = await screen.findByRole('region', { name: 'Go live' })
    expect(within(card).getByText(/An admin reviews your profile before it appears in search\. This is separate from the Verified badge\./)).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Submit for review' }))
    await waitFor(() => expect(verificationApi.submitBusinessForReview).toHaveBeenCalledWith('01jfake0000000000000000001'))
  })

  it('lists what is missing on the Work tab and hides once the profile is published', async () => {
    renderRoute('/supplier/test-supplier')
    const user = userEvent.setup()
    const card = await screen.findByRole('region', { name: 'Go live' })
    // Opens at the first step that is not done.
    expect(within(card).getByRole('group', { name: 'Step 1 of 5: Category' })).toBeInTheDocument()
    // One list: no checklist and no Verified card beside it.
    expect(screen.queryByRole('heading', { name: 'Profile checklist' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Get the Verified badge' })).not.toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Review' }))
    expect(within(card).getByRole('button', { name: 'Submit for review' })).toBeDisabled()
    await user.click(within(card).getByRole('button', { name: 'Add your Facebook link' }))
    expect(within(card).getByRole('group', { name: 'Step 3 of 5: Contact' })).toHaveFocus()
  })

  it('saves a step on Next, stays when nothing is chosen, and opens the next step', async () => {
    api.replaceSelection.mockResolvedValue(createBusiness({ categories: ready.categories }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier')
    const card = await screen.findByRole('region', { name: 'Go live' })
    await user.click(await within(card).findByRole('button', { name: 'Next' }))
    expect(within(card).getByText('Choose at least one category.')).toBeInTheDocument()
    expect(api.replaceSelection).not.toHaveBeenCalled()
    await user.click(within(card).getByRole('checkbox', { name: 'Catering' }))
    await user.click(within(card).getByRole('button', { name: 'Next' }))
    expect(await within(card).findByRole('group', { name: 'Step 2 of 5: Area' })).toBeInTheDocument()
    expect(api.replaceSelection).toHaveBeenCalledWith('01jfake0000000000000000001', 'categories', ['catering'])
    expect(within(card).getByRole('button', { name: 'Category, done' })).toBeInTheDocument()
  })

  it('needs the Facebook link on the contact step, and sends only what the step shows', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, facebook_url: null }))
    api.updateBusiness.mockResolvedValue(createBusiness(ready))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier')
    const card = await screen.findByRole('region', { name: 'Go live' })
    await user.click(await within(card).findByRole('button', { name: 'Next' }))
    expect(await within(card).findByText('Add your Facebook link, so customers can message you.')).toBeInTheDocument()
    await user.type(within(card).getByLabelText('Facebook link'), 'facebook.com/testpage')
    await user.click(within(card).getByRole('button', { name: 'Next' }))
    expect(await within(card).findByRole('group', { name: 'Step 4 of 5: Photos' })).toBeInTheDocument()
    expect(api.updateBusiness).toHaveBeenCalledWith('01jfake0000000000000000001', { base_location: null, facebook_url: 'https://facebook.com/testpage' })
  })

  it('asks before leaving a step with changes that are not saved', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier')
    const card = await screen.findByRole('region', { name: 'Go live' })
    await user.click(await within(card).findByRole('checkbox', { name: 'Catering' }))
    await user.click(within(card).getByRole('button', { name: 'Photos, done' }))
    expect(confirm).toHaveBeenCalledOnce()
    expect(within(card).getByRole('checkbox', { name: 'Catering' })).toBeChecked()
    confirm.mockRestore()
  })

  it('has the email address as a step, because the server refuses to submit without it', async () => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ email_verified: false }))
    vi.mocked(authApi.resendVerificationEmail).mockResolvedValue('A new link is on its way.')
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, completeness: { score: 80, missing: [{ key: 'photos', label: 'Add at least 3 photos to your portfolio' }] } }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/dashboard')
    const card = await screen.findByRole('region', { name: 'Go live' })
    expect(await within(card).findByRole('group', { name: 'Step 1 of 6: Email' })).toBeInTheDocument()
    // Said once: no banner above the card.
    expect(screen.getAllByRole('button', { name: 'Send a new link' })).toHaveLength(1)
    await user.click(within(card).getByRole('button', { name: 'Send a new link' }))
    expect(await within(card).findByRole('status')).toHaveTextContent('A new link is on its way.')
    await user.click(within(card).getByRole('button', { name: 'Photos' }))
    expect(within(card).getByRole('link', { name: 'Add photos' })).toHaveAttribute('href', '/supplier/test-supplier/photos')
  })

  it('needs 3 photos before it can be submitted', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, completeness: { score: 80, missing: [{ key: 'photos', label: 'Add at least 3 photos to your portfolio' }] } }))
    const user = userEvent.setup()
    renderRoute('/supplier/test-supplier/dashboard')
    const card = await screen.findByRole('region', { name: 'Go live' })
    expect(within(card).getByRole('group', { name: 'Step 4 of 5: Photos' })).toBeInTheDocument()
    await user.click(within(card).getByRole('button', { name: 'Next' }))
    expect(within(card).getByRole('button', { name: 'Submit for review' })).toBeDisabled()
  })

  it.each(['draft', 'pending_review', 'rejected'])('shows only the tabs a %s business needs, and the open one', async (status) => {
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, status }))
    renderRoute('/supplier/test-supplier/dashboard')
    const tabs = await screen.findByRole('navigation', { name: 'Your profile' })
    expect(within(tabs).getAllByRole('link').map((link) => link.textContent)).toEqual(['Work', 'Services', 'Verification', 'Dashboard'])
  })

  it('shows the checklist and the Verified card again once it is submitted', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, status: 'pending_review' }))
    renderRoute('/supplier/test-supplier')
    expect(await screen.findByRole('heading', { name: 'Profile checklist' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Get the Verified badge' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Go live' })).not.toBeInTheDocument()
  })

  it('is not shown for a published profile', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, status: 'published' }))
    renderRoute('/supplier/test-supplier/dashboard')
    await screen.findByRole('region', { name: "What's next" })
    expect(screen.queryByRole('region', { name: 'Go live' })).not.toBeInTheDocument()
  })
})

describe('suspended or unpublished profile', () => {
  const decision = { type: 'business_suspended', reason: 'The photos belong to another supplier.', can_ask_review: true }

  it('says so on every tab, with the reason and the way to ask for a review, and offers no edits', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, status: 'suspended', decisions: [decision] as never }))
    renderRoute('/supplier/test-supplier')
    expect(await screen.findByText(/The photos belong to another supplier\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ask for a review' })).toHaveAttribute('href', '/supplier/test-supplier/dashboard')
    expect(screen.queryByRole('button', { name: 'Edit profile info' })).not.toBeInTheDocument()
  })

  it('links to the contact page when no reason was recorded', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ ...ready, status: 'suspended' }))
    renderRoute('/supplier/test-supplier/dashboard')
    expect(await screen.findByRole('link', { name: 'How to contact foreventsPh' })).toHaveAttribute('href', '/contact')
    expect(screen.queryByText(/Reason:/)).not.toBeInTheDocument()
  })
})

describe('tab badges', () => {
  it('counts new inquiries and unopened leads on the tabs, with an accessible name', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ status: 'published' }))
    api.getLeads.mockResolvedValue(page(1))
    renderRoute('/supplier/test-supplier')
    expect(await screen.findByRole('link', { name: 'Inquiries, 2 new' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Leads, 1 new' })).toBeInTheDocument()
    expect(api.getLeads).toHaveBeenCalledWith('01jfake0000000000000000001', { status: 'delivered' })
  })

  it('shows no badge when nothing is new', async () => {
    api.getBusiness.mockResolvedValue(createBusiness({ status: 'published' }))
    api.getInquiries.mockResolvedValue(page(0))
    renderRoute('/supplier/test-supplier/dashboard')
    // The next steps appear once both counts have loaded.
    expect(await screen.findByText('Complete your profile (0% done)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inquiries' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Leads' })).toBeInTheDocument()
  })
})
