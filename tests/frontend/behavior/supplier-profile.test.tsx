import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import * as supplierApi from '@/lib/supplier/api'
import * as portfolioApi from '@/lib/supplier/portfolio-api'
import * as publicApi from '@/lib/taxonomy/public'
import { createBusiness, createEntitlements } from '../fixtures/business'
import { createMe } from '../fixtures/me'
import { router } from '../support/inertia'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/api')>()
  return { ...actual, fetchMe: vi.fn(), logout: vi.fn() }
})
vi.mock('@/lib/supplier/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/api')>()
  return { ...actual, getBusiness: vi.fn(), updateBusiness: vi.fn(), uploadBusinessImage: vi.fn(), replaceSelection: vi.fn(), getEntitlements: vi.fn(), deleteBusiness: vi.fn(), createBusiness: vi.fn() }
})
vi.mock('@/lib/supplier/portfolio-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/portfolio-api')>()
  return { ...actual, getPortfolio: vi.fn(async () => []), getAlbums: vi.fn(async () => []) }
})
// The photo viewer asks for the public profile.
vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn(() => new Promise<never>(() => {})) }
})
vi.mock('@/lib/taxonomy/public', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/taxonomy/public')>()
  return { ...actual, listCategories: vi.fn(), listEventTypes: vi.fn(), listLocations: vi.fn() }
})

const auth = vi.mocked(authApi)
const supplier = vi.mocked(supplierApi)
const taxonomy = vi.mocked(publicApi)

const province = { slug: 'negros-occidental', name: 'Negros Occidental', type: 'province' as const, psgc_code: null, parent: null }
const town = (slug: string, name: string) => ({
  slug,
  name,
  type: 'city' as const,
  psgc_code: null,
  parent: { slug: 'negros-occidental', name: 'Negros Occidental' },
})

beforeEach(() => {
  vi.clearAllMocks()
  auth.fetchMe.mockResolvedValue(createMe())
  supplier.getBusiness.mockResolvedValue(createBusiness())
  supplier.getEntitlements.mockResolvedValue(createEntitlements(2))
  taxonomy.listCategories.mockResolvedValue([
    { slug: 'photography', name: 'Photography', description: null, icon_key: 'camera', published_supplier_count: 0 },
    { slug: 'catering', name: 'Catering', description: null, icon_key: 'utensils', published_supplier_count: 0 },
  ])
  taxonomy.listEventTypes.mockResolvedValue([{ slug: 'wedding', name: 'Wedding' }])
  taxonomy.listLocations.mockResolvedValue([
    province,
    town('kabankalan-city', 'City of Kabankalan'),
    town('himamaylan-city', 'City of Himamaylan'),
  ])
})

/** The profile sections live in the "Edit profile info" dialog (UI_UX_GUIDELINES §11.1). */
async function openEditor(user: ReturnType<typeof userEvent.setup>, tab = 'Business details') {
  const view = renderRoute('/supplier/profile')
  await user.click(await screen.findByRole('button', { name: 'Edit profile info' }))
  await user.click(await screen.findByRole('tab', { name: tab }))
  return view
}

describe('supplier business profile', () => {
  it('uploads a logo only after the rights confirmation, then confirms when processing finishes', async () => {
    const user = userEvent.setup()
    supplier.uploadBusinessImage.mockResolvedValue(createBusiness({ logo: { processing_status: 'pending', url: null } }))
    renderRoute('/supplier/profile')
    await user.click(await screen.findByRole('button', { name: 'Change profile picture' }))

    const input = await screen.findByLabelText('Profile picture')
    const file = new File(['x'], 'logo.png', { type: 'image/png' })
    await user.upload(input, file)
    expect(supplier.uploadBusinessImage).not.toHaveBeenCalled()
    await user.click(screen.getByRole('checkbox', { name: /own these images/ }))

    await waitFor(() => expect(supplier.uploadBusinessImage).toHaveBeenCalledWith('01jfake0000000000000000001', 'logo', file, true))
    expect(await screen.findByText(/Uploaded\. Processing, it appears here/)).toBeInTheDocument()

    // The profile keeps checking until the worker has finished, then confirms without a reload.
    supplier.getBusiness.mockResolvedValue(createBusiness({ logo: { processing_status: 'ready', url: 'https://img.example.test/logo.webp' } }))
    expect(await screen.findByText('Uploaded. It now shows on your profile.', {}, { timeout: 5000 })).toBeInTheDocument()
  })

  it('shows the Behance-style profile with the checklist, add rows and empty work state', async () => {
    const user = userEvent.setup()
    supplier.getBusiness.mockResolvedValue(createBusiness({ status: 'pending_review' }))
    renderRoute('/supplier/profile')

    expect(await screen.findByRole('heading', { level: 1, name: 'Test Supplier' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Profile 0% complete' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add tagline' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Upload your first photos' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start verification' })).toHaveAttribute('href', '/supplier/test-supplier/verification')

    await user.click(screen.getByRole('button', { name: 'Expand checklist' }))
    await user.click(screen.getByRole('button', { name: 'Add a short tagline' }))
    expect(await screen.findByRole('dialog', { name: 'Edit profile info' })).toBeInTheDocument()
  })

  it('saves business details and shows server validation on the web address', async () => {
    const user = userEvent.setup()
    supplier.updateBusiness.mockRejectedValueOnce(
      new ApiError({
        message: 'The submitted data is invalid.',
        status: 422,
        code: 'VALIDATION_ERROR',
        details: { slug: ['This web address is already taken. Try another one.'] },
      }),
    )
    await openEditor(user)

    const slug = await screen.findByLabelText('foreventsPh profile link')
    await user.clear(slug)
    await user.type(slug, 'lens-and-light')
    expect(screen.getByText(/Links to your old address will keep working/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Tagline (optional)'), 'Weddings and debuts')
    await user.click(screen.getByRole('button', { name: 'Save details' }))

    expect(await screen.findByText('This web address is already taken. Try another one.')).toBeInTheDocument()
    expect(supplier.updateBusiness).toHaveBeenCalledWith('01jfake0000000000000000001', {
      name: 'Test Supplier',
      slug: 'lens-and-light',
      tagline: 'Weddings and debuts',
      description: null,
      years_in_business: null,
    })
  })

  it('points a pasted website to the Contact section instead of saving it as the profile link', async () => {
    const user = userEvent.setup()
    await openEditor(user)

    const slug = await screen.findByLabelText('foreventsPh profile link')
    await user.clear(slug)
    await user.type(slug, 'https://sample-studio.example.test/')
    await user.click(screen.getByRole('button', { name: 'Save details' }))

    expect(await screen.findByText(/not your website\. Add your website under Contact and links/)).toBeInTheDocument()
    expect(supplier.updateBusiness).not.toHaveBeenCalled()
  })

  it('asks before closing the editor with unsaved text, and does not start in the name field', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await openEditor(user)
    const tagline = await screen.findByLabelText('Tagline (optional)')
    expect(screen.getByLabelText('Business name')).not.toHaveFocus()
    await user.type(tagline, 'Weddings')
    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledOnce()
    expect(screen.getByRole('dialog', { name: 'Edit profile info' })).toBeInTheDocument()
    await user.clear(tagline)
    await user.keyboard('{Escape}')
    expect(confirm).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    confirm.mockRestore()
  })

  it('shows one section at a time, keeps text typed in another tab and marks that tab', async () => {
    const user = userEvent.setup()
    await openEditor(user)
    await user.type(await screen.findByLabelText('Tagline (optional)'), 'Weddings')
    await user.click(screen.getByRole('tab', { name: 'Categories' }))
    expect(screen.getByRole('heading', { name: 'Categories' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Business details' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Business details.*not saved yet/ }))
    expect(screen.getByLabelText('Tagline (optional)')).toHaveValue('Weddings')
    await user.clear(screen.getByLabelText('Tagline (optional)'))
    expect(screen.getByRole('tab', { name: 'Business details' })).toBeInTheDocument()
  })

  it('opens a link to a section at its tab', async () => {
    renderRoute('/supplier/test-supplier?edit=service-areas')
    expect(await screen.findByRole('tab', { name: 'Service areas' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: 'Service areas' })).toHaveFocus()
  })

  it('asks once before a reload, or another page, would lose text in two sections', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await openEditor(user)
    await user.type(await screen.findByLabelText('Tagline (optional)'), 'Weddings')
    await user.type(screen.getByLabelText(/^Website/), 'studio.example')
    const reload = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(reload)
    expect(reload.defaultPrevented).toBe(true)
    router.visit('/about')
    expect(confirm).toHaveBeenCalledOnce()
    expect(router.state.location.pathname).toBe('/supplier/test-supplier')
    confirm.mockRestore()
  })

  it('saves contact details, sending empty fields as null', async () => {
    const user = userEvent.setup()
    supplier.updateBusiness.mockResolvedValue(createBusiness({ public_phone: '+639171234567' }))
    await openEditor(user, 'Contact and links')

    await user.selectOptions(await screen.findByLabelText('Where your business is based'), 'kabankalan-city')
    await user.type(screen.getByLabelText('Public phone (optional)'), '0917 123 4567')
    await user.click(screen.getByRole('button', { name: 'Save location and contact' }))

    await waitFor(() =>
      expect(supplier.updateBusiness).toHaveBeenCalledWith(
        '01jfake0000000000000000001',
        expect.objectContaining({ base_location: 'kabankalan-city', public_phone: '0917 123 4567', public_email: null }),
      ),
    )
  })

  it('completes a link typed without https and rejects one that is not a link', async () => {
    const user = userEvent.setup()
    await openEditor(user, 'Contact and links')

    await user.type(await screen.findByLabelText('Facebook link (required to publish)'), 'my page')
    await user.click(screen.getByRole('button', { name: 'Save location and contact' }))

    expect(await screen.findByText('Enter the full link to your Facebook Page or profile, starting with https://.')).toBeInTheDocument()
    expect(supplier.updateBusiness).not.toHaveBeenCalled()

    supplier.updateBusiness.mockResolvedValue(createBusiness())
    await user.clear(screen.getByLabelText('Facebook link (required to publish)'))
    await user.type(screen.getByLabelText('Facebook link (required to publish)'), 'facebook.com/testpage')
    await user.click(screen.getByRole('button', { name: 'Save location and contact' }))
    await waitFor(() => expect(supplier.updateBusiness).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ facebook_url: 'https://facebook.com/testpage' })))
  })

  it('tests the Messenger link before saving, also for a Page without a username, and refuses a group link', async () => {
    const user = userEvent.setup()
    await openEditor(user, 'Contact and links')
    const field = await screen.findByLabelText('Facebook link (required to publish)')
    expect(screen.queryByRole('link', { name: 'Test your Messenger link' })).not.toBeInTheDocument()

    await user.type(field, 'facebook.com/groups/602500000000000/user/100012345678/')
    expect(screen.queryByRole('link', { name: 'Test your Messenger link' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save location and contact' }))
    expect(await screen.findByText(/This link is inside a Facebook group/)).toBeInTheDocument()
    expect(supplier.updateBusiness).not.toHaveBeenCalled()

    await user.clear(field)
    await user.type(field, 'facebook.com/profile.php?id=100012345678')
    expect(screen.getByRole('link', { name: 'Test your Messenger link' })).toHaveAttribute('href', 'https://m.me/100012345678')
  })

  it('saves categories with the chosen main category first', async () => {
    const user = userEvent.setup()
    supplier.replaceSelection.mockResolvedValue(createBusiness())
    await openEditor(user, 'Categories')

    const section = (await screen.findByRole('heading', { name: 'Categories' })).closest('section')!
    await user.click(within(section).getByLabelText('Photography'))
    await user.click(within(section).getByLabelText('Catering'))
    await user.selectOptions(within(section).getByLabelText('Main category'), 'catering')
    await user.click(within(section).getByRole('button', { name: 'Save categories' }))

    await waitFor(() =>
      expect(supplier.replaceSelection).toHaveBeenCalledWith('01jfake0000000000000000001', 'categories', ['catering', 'photography']),
    )
  })

  it('requires at least one category', async () => {
    const user = userEvent.setup()
    supplier.getBusiness.mockResolvedValue(
      createBusiness({ categories: [{ slug: 'photography', name: 'Photography', is_primary: true, is_active: true, presentation: 'gallery' }] }),
    )
    await openEditor(user, 'Categories')

    const section = (await screen.findByRole('heading', { name: 'Categories' })).closest('section')!
    await user.click(within(section).getByLabelText('Photography'))
    await user.click(within(section).getByRole('button', { name: 'Save categories' }))

    expect(within(section).getByText('Choose at least one category.')).toBeInTheDocument()
    expect(supplier.replaceSelection).not.toHaveBeenCalled()
  })

  it('stops at the plan limit for service areas and explains why', async () => {
    const user = userEvent.setup()
    await openEditor(user, 'Service areas')

    const section = (await screen.findByRole('heading', { name: 'Service areas' })).closest('section')!
    expect(await within(section).findByText('0 of 2 chosen · Free plan limit')).toBeInTheDocument()
    await user.click(within(section).getByLabelText(/Negros Occidental · whole province/))
    await user.click(within(section).getByLabelText(/City of Kabankalan/))

    expect(within(section).getByText('2 of 2 chosen · Free plan limit')).toBeInTheDocument()
    expect(within(section).getByLabelText(/City of Himamaylan/)).toBeDisabled()
  })

  it('shows which places the plan hides, and how to choose', async () => {
    const user = userEvent.setup()
    const area = (slug: string, name: string, hidden_by_plan: boolean) => ({ slug, name, type: 'city', province: null, is_active: true, hidden_by_plan })
    supplier.getBusiness.mockResolvedValue(createBusiness({ service_areas: [area('kabankalan-city', 'City of Kabankalan', false), area('himamaylan-city', 'City of Himamaylan', true)] }))
    await openEditor(user, 'Service areas')
    expect(screen.getByText('Hidden by your plan: City of Himamaylan')).toBeInTheDocument()
    const section = (await screen.findByRole('heading', { name: 'Service areas' })).closest('section')!
    expect(within(section).getByText(/Untick the places you do not need/)).toBeInTheDocument()
    expect(await within(section).findByLabelText(/City of Himamaylan.*hidden by your plan/)).toBeChecked()
  })

  it('leaves out a saved area that is no longer offered', async () => {
    const user = userEvent.setup()
    const closed = { slug: 'closed-town', name: 'Closed Town' } as never
    supplier.getBusiness.mockResolvedValue(createBusiness({ service_areas: [closed] }))
    await openEditor(user, 'Service areas')
    const section = (await screen.findByRole('heading', { name: 'Service areas' })).closest('section')!
    await user.click(await within(section).findByLabelText(/City of Kabankalan/))
    await user.click(within(section).getByRole('button', { name: 'Save service areas' }))
    await waitFor(() => expect(supplier.replaceSelection.mock.calls[0]?.slice(-1)).toEqual([['kabankalan-city']]))
  })

  it('shows the server message when the plan limit is exceeded', async () => {
    const user = userEvent.setup()
    supplier.getEntitlements.mockResolvedValue(createEntitlements(5))
    supplier.replaceSelection.mockRejectedValue(
      new ApiError({
        message: 'The submitted data is invalid.',
        status: 422,
        code: 'VALIDATION_ERROR',
        details: { service_areas: ['Your current plan allows up to 3 service areas.'] },
      }),
    )
    await openEditor(user, 'Service areas')

    const section = (await screen.findByRole('heading', { name: 'Service areas' })).closest('section')!
    await user.click(within(section).getByLabelText(/City of Kabankalan/))
    await user.click(within(section).getByRole('button', { name: 'Save service areas' }))

    expect(await within(section).findByText('Your current plan allows up to 3 service areas.')).toBeInTheDocument()
  })

  it('explains when no places are open yet', async () => {
    taxonomy.listLocations.mockResolvedValue([])
    await openEditor(userEvent.setup(), 'Service areas')

    expect(await screen.findByText(/No places are open yet. foreventsPh starts in City of Kabankalan; places/)).toBeInTheDocument()
  })

  it('lets an owner of two businesses switch between them', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue(
      createMe({
        suppliers: [
          { id: '01jfake0000000000000000001', name: 'Test Supplier', slug: 'test-supplier', status: 'draft', role: 'owner' },
          { id: '01jfake0000000000000000002', name: 'Second Brand', slug: 'second-brand', status: 'draft', role: 'owner' },
        ],
      }),
    )
    renderRoute('/supplier/profile')

    await user.selectOptions(await screen.findByLabelText('Business'), '01jfake0000000000000000002')
    await waitFor(() => expect(supplier.getBusiness).toHaveBeenCalledWith('01jfake0000000000000000002'))
  })

  it('stays on the same business after its profile link changes, not on the first one', async () => {
    const user = userEvent.setup()
    const first = { id: '01jfake0000000000000000002', name: 'First Brand', slug: 'first-brand', status: 'draft' as const, role: 'owner' as const }
    const mine = { id: '01jfake0000000000000000001', name: 'Test Supplier', slug: 'test-supplier', status: 'draft' as const, role: 'owner' as const }
    auth.fetchMe.mockResolvedValue(createMe({ suppliers: [first, mine] }))
    renderRoute('/supplier/test-supplier')
    await user.click(await screen.findByRole('button', { name: 'Edit profile info' }))
    const link = await screen.findByLabelText('foreventsPh profile link')
    await user.clear(link)
    await user.type(link, 'renamed')
    supplier.updateBusiness.mockResolvedValue(createBusiness({ slug: 'renamed' }))
    auth.fetchMe.mockResolvedValue(createMe({ suppliers: [first, { ...mine, slug: 'renamed' }] }))
    await user.click(screen.getByRole('button', { name: 'Save details' }))
    await waitFor(() => expect(supplier.updateBusiness).toHaveBeenCalled())
    await waitFor(() => expect(auth.fetchMe.mock.calls.length).toBeGreaterThan(1))
    expect(supplier.getBusiness).not.toHaveBeenCalledWith(first.id)
  })

  it('owner deletes the business only after typing its name, then lands on the supplier profile', async () => {
    const user = userEvent.setup()
    supplier.deleteBusiness.mockResolvedValue()
    renderRoute('/supplier/test-supplier')
    await user.click(await screen.findByRole('button', { name: 'Edit profile info' }))
    await user.click(await screen.findByRole('tab', { name: 'Manage business' }))
    const section = await screen.findByRole('region', { name: 'Delete business' })
    const button = within(section).getByRole('button', { name: 'Delete business' })
    expect(button).toBeDisabled()
    await user.type(within(section).getByLabelText('Type Test Supplier to confirm'), 'Test')
    expect(button).toBeDisabled()
    await user.type(within(section).getByLabelText('Type Test Supplier to confirm'), ' Supplier')
    auth.fetchMe.mockResolvedValue(createMe({ suppliers: [] }))
    await user.click(button)
    await waitFor(() => expect(supplier.deleteBusiness).toHaveBeenCalledWith('01jfake0000000000000000001', 'Test Supplier'))
    expect(await screen.findByText('This account has no business yet.')).toBeInTheDocument()
  })

  it('lets an account without a business add one and opens its profile', async () => {
    const user = userEvent.setup()
    auth.fetchMe.mockResolvedValue(createMe({ suppliers: [] }))
    supplier.createBusiness.mockImplementation(async () => {
      auth.fetchMe.mockResolvedValue(createMe())
      return createBusiness()
    })
    const view = renderRoute('/supplier/profile')
    await user.type(await screen.findByLabelText('Business name'), '  Test Supplier ')
    await user.click(screen.getByRole('button', { name: 'Add business' }))
    expect(supplier.createBusiness).toHaveBeenCalledWith('Test Supplier')
    expect(await screen.findByRole('heading', { level: 1, name: 'Test Supplier' })).toBeInTheDocument()
    expect(view.router.state.location.pathname).toBe('/supplier/test-supplier')
  })

  it('never calls an account that is loading or failed to load one without a business', async () => {
    const user = userEvent.setup()
    let fail: (reason: ApiError) => void = () => {}
    auth.fetchMe.mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))
    renderRoute('/supplier/test-supplier/plan')
    expect(await screen.findByText('Loading your business profile…')).toBeInTheDocument()
    expect(screen.queryByText('This account has no business yet.')).not.toBeInTheDocument()

    fail(new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' }))
    expect(await screen.findByText('Server error.')).toBeInTheDocument()
    expect(screen.queryByText('This account has no business yet.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Plan' })).toBeInTheDocument()
  })

  it('tells an editor that only the owner can send documents for the badge', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({ status: 'pending_review', role: 'editor' }))
    renderRoute('/supplier/test-supplier')
    expect(await screen.findByText('Only the owner can send documents.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Start verification' })).not.toBeInTheDocument()
  })

  it('lets an editor change the profile, but not the name, link and contact details', async () => {
    const user = userEvent.setup()
    supplier.getBusiness.mockResolvedValue(createBusiness({ role: 'editor' }))
    supplier.updateBusiness.mockResolvedValue(createBusiness({ role: 'editor', tagline: 'New tagline' }))
    renderRoute('/supplier/test-supplier?edit=details')
    expect(await screen.findByLabelText('Business name')).toHaveAttribute('readonly')
    expect(screen.getByLabelText('Business name')).toHaveAccessibleDescription('Only the owner can change this.')
    for (const label of ['foreventsPh profile link', 'Public email (optional)', 'Public phone (optional)', 'Facebook link (required to publish)', 'Instagram (optional)', 'TikTok (optional)', 'Website (optional)']) {
      expect(screen.getByLabelText(label), label).toHaveAttribute('readonly')
    }
    expect(screen.getByLabelText('Street address (optional)')).not.toHaveAttribute('readonly')

    await user.type(screen.getByLabelText('Tagline (optional)'), 'New tagline')
    await user.click(screen.getByRole('button', { name: 'Save details' }))
    await waitFor(() => expect(supplier.updateBusiness).toHaveBeenCalled())
    expect(supplier.updateBusiness.mock.calls[0][1]).not.toHaveProperty('name')
    expect(supplier.updateBusiness.mock.calls[0][1]).not.toHaveProperty('slug')
  })

  it('saves an address for an editor when an older Facebook link would be refused today', async () => {
    const user = userEvent.setup()
    const business = createBusiness({ role: 'editor', facebook_url: 'https://www.facebook.com/61550001112223' })
    supplier.getBusiness.mockResolvedValue(business)
    supplier.updateBusiness.mockResolvedValue(business)
    renderRoute('/supplier/test-supplier?edit=contact')
    expect(await screen.findByLabelText('Public phone (optional)')).toHaveAccessibleDescription('Only the owner can change this.')
    await user.type(screen.getByLabelText('Street address (optional)'), ' 12')
    await user.click(screen.getByRole('button', { name: 'Save location and contact' }))
    await waitFor(() => expect(supplier.updateBusiness).toHaveBeenCalled())
    expect(Object.keys(supplier.updateBusiness.mock.calls[0][1]).sort()).toEqual(['address_line', 'base_location', 'show_address'])
  })

  it('opens the business\'s Facebook link and website in a new tab', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({ facebook_url: 'https://www.facebook.com/testpage', website_url: 'https://test.example/' }))
    renderRoute('/supplier/test-supplier')
    const page = await screen.findByRole('link', { name: 'facebook.com/testpage' })
    expect(page).toHaveAttribute('href', 'https://www.facebook.com/testpage')
    expect(page).toHaveAttribute('target', '_blank')
    expect(screen.getByRole('link', { name: 'test.example' })).toHaveAttribute('href', 'https://test.example/')
  })

  it('says why a logo was refused, before and after the upload', async () => {
    const user = userEvent.setup({ applyAccept: false })
    supplier.uploadBusinessImage.mockRejectedValue(new ApiError({ message: 'The submitted data is invalid.', status: 422, code: 'VALIDATION_FAILED', details: { image: ['The logo must be at least 200 pixels wide.'] } }))
    renderRoute('/supplier/test-supplier')
    await user.click(await screen.findByRole('button', { name: 'Change profile picture' }))
    const input = await screen.findByLabelText('Profile picture')
    await user.click(screen.getByRole('checkbox', { name: /own these images/ }))
    await user.upload(input, new File(['x'], 'logo.gif', { type: 'image/gif' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Not added: logo.gif.')
    expect(supplier.uploadBusinessImage).not.toHaveBeenCalled()
    await user.upload(input, new File(['x'], 'logo.png', { type: 'image/png' }))
    expect(await screen.findByText('The logo must be at least 200 pixels wide.')).toBeInTheDocument()
    expect(screen.queryByText(/Not added: /)).not.toBeInTheDocument()
  })

  it('Work tab: says when the photos cannot load, then shows videos and photos once they are ready', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({ status: 'published' }))
    const user = userEvent.setup()
    const item = (overrides: Partial<portfolioApi.PortfolioItem>): portfolioApi.PortfolioItem => ({
      id: '01jphoto0000000000000000001', type: 'image', video: null, album: null, caption: null, alt_text: 'Stage lights', visibility: 'visible', moderation_status: 'approved',
      sort_order: 0, processing_status: 'pending', size_bytes: 1, image: {}, created_at: null, ...overrides,
    })
    const video = item({ id: '01jvideo0000000000000000001', type: 'video_link', caption: 'Same-day edit', processing_status: null, video: { provider: 'youtube', url: 'https://youtu.be/x', embed_url: 'https://youtu.be/x' } })
    const ready = item({ processing_status: 'ready', image: { card: { disk: 'public', path: 'x', url: '/storage/x.webp', width: 8, height: 6, mime_type: 'image/webp' } } })
    vi.mocked(portfolioApi.getPortfolio)
      .mockRejectedValueOnce(new ApiError({ message: 'Server error.', status: 500, code: 'SERVER_ERROR' }))
      .mockResolvedValueOnce([item({}), video]).mockResolvedValue([ready, video])
    renderRoute('/supplier/test-supplier')

    expect(await screen.findByText('Server error.')).toBeInTheDocument()
    expect(screen.queryByText('Upload your first photos')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Processing…')).toBeInTheDocument()
    expect(screen.getByText('Same-day edit')).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Stage lights' }, { timeout: 5000 })).toBeInTheDocument()
    vi.mocked(portfolioApi.getPortfolio).mockResolvedValue([])
  }, 10_000)

  it('Work tab: shows an album as one picture that opens all its photos, then the other work', async () => {
    const user = userEvent.setup()
    const item = (n: number, album: string | null, overrides: Partial<portfolioApi.PortfolioItem> = {}): portfolioApi.PortfolioItem => ({
      id: `01jphoto000000000000000000${n}`, type: 'image', video: null, album, caption: null, alt_text: `Photo ${n}`, visibility: 'visible', moderation_status: 'approved',
      sort_order: n, processing_status: 'ready', size_bytes: 1, created_at: null,
      image: { card: { disk: 'public', path: 'x', url: `/storage/${n}.webp`, width: 8, height: 6, mime_type: 'image/webp' } }, ...overrides,
    })
    const albumId = '01jalbum0000000000000000001'
    const album: portfolioApi.PortfolioAlbum = {
      id: albumId, title: 'Team shoot', description: null, event_type: null, location: null, event_month: null, category: null, service: null,
      cover: item(2, null).id, layout: 'gallery', tags: [], visibility: 'hidden', sort_order: 0, items_count: 3,
    }
    vi.mocked(portfolioApi.getPortfolio).mockResolvedValue([item(1, albumId), item(2, albumId), item(3, albumId, { processing_status: 'pending', image: {} }), item(4, null)])
    vi.mocked(portfolioApi.getAlbums).mockResolvedValue([album, { ...album, id: '01jalbum0000000000000000002', title: 'Empty album' }])
    supplier.getBusiness.mockResolvedValue(createBusiness({ status: 'published' }))
    renderRoute('/supplier/test-supplier')

    const albums = await screen.findByRole('list', { name: 'Albums' })
    const card = within(albums).getByRole('button', { name: /Team shoot/ })
    expect(within(albums).getAllByRole('button')).toEqual([card])
    expect(card).toHaveTextContent('3 items · Hidden')
    expect(card.querySelector('img')).toHaveAttribute('src', '/storage/2.webp')
    expect(screen.queryByRole('img', { name: 'Photo 1' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Work' })).getByRole('img', { name: 'Photo 4' })).toBeInTheDocument()

    await user.click(card)
    const gallery = await screen.findByRole('dialog', { name: 'All photos in Team shoot' })
    expect(within(gallery).getAllByRole('img').map((img) => img.getAttribute('alt'))).toEqual(['Photo 1', 'Photo 2'])
    await user.click(within(gallery).getByRole('button', { name: 'Photo 2' }))
    expect(await screen.findByRole('dialog', { name: /^Team shoot by / })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(card).toHaveFocus()
    vi.mocked(portfolioApi.getPortfolio).mockResolvedValue([])
    vi.mocked(portfolioApi.getAlbums).mockResolvedValue([])
  })

  it('shows a refused deletion and stays on the page', async () => {
    const user = userEvent.setup()
    supplier.deleteBusiness.mockRejectedValue(new ApiError({ message: 'Invalid', status: 422, code: 'VALIDATION_FAILED', details: { confirm_name: ['The name does not match. Type it exactly as shown.'] } }))
    const view = renderRoute('/supplier/test-supplier')
    await user.click(await screen.findByRole('button', { name: 'Edit profile info' }))
    await user.click(await screen.findByRole('tab', { name: 'Manage business' }))
    await user.type(await screen.findByLabelText('Type Test Supplier to confirm'), 'Test Supplier')
    await user.click(screen.getByRole('button', { name: 'Delete business' }))
    expect(await screen.findByText('The name does not match. Type it exactly as shown.')).toBeInTheDocument()
    expect(view.router.state.location.pathname).toBe('/supplier/test-supplier')
  })

  it('opens the logo dialog from a link', async () => {
    renderRoute('/supplier/test-supplier?edit=logo')
    expect(await screen.findByRole('dialog', { name: 'Profile picture and cover photo' })).toBeInTheDocument()
  })

  it('does not say "1 left" in the checklist once the profile is complete', async () => {
    supplier.getBusiness.mockResolvedValue(createBusiness({ status: 'published', completeness: { score: 100, missing: [{ key: 'attributes', label: 'Add details for Catering' }] } }))
    renderRoute('/supplier/test-supplier')
    expect(await screen.findByText('Profile complete. 1 optional detail left')).toBeInTheDocument()
  })

  it('does not offer deletion to staff', async () => {
    const user = userEvent.setup()
    supplier.getBusiness.mockResolvedValue(createBusiness({ role: 'staff' }))
    renderRoute('/supplier/test-supplier')
    await user.click(await screen.findByRole('button', { name: 'Edit profile info' }))
    await user.click(await screen.findByRole('tab', { name: 'Manage business' }))
    await screen.findByRole('heading', { name: 'Add another business' })
    expect(screen.queryByRole('region', { name: 'Delete business' })).not.toBeInTheDocument()
  })
})
