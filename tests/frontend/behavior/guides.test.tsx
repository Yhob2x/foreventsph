import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { guideBlocks } from '@/lib/guide-text'
import type { AdminGuide } from '@/lib/admin/guides-api'
import { guideSuppliersHref } from '@/lib/public/guides'
import { renderRoute } from '../support/render-with-providers'

const auth = vi.hoisted(() => ({ fetchMe: vi.fn() }))
vi.mock('@/lib/auth/api', async (original) => ({ ...(await original<typeof import('@/lib/auth/api')>()), ...auth }))
const guides = vi.hoisted(() => ({ listGuides: vi.fn(), saveGuide: vi.fn(async () => {}), deleteGuide: vi.fn(async () => {}) }))
vi.mock('@/lib/admin/guides-api', async (original) => ({ ...(await original<typeof import('@/lib/admin/guides-api')>()), ...guides }))
vi.mock('@/lib/taxonomy/public', async (original) => ({
  ...(await original<typeof import('@/lib/taxonomy/public')>()),
  listEventTypes: vi.fn(async () => [{ slug: 'wedding', name: 'Wedding' }]),
  listCategories: vi.fn(async () => [{ slug: 'photography', name: 'Photography', description: null, icon_key: null, published_supplier_count: 1 }]),
  listLocations: vi.fn(async () => [{ slug: 'kabankalan-city', name: 'City of Kabankalan', type: 'city', psgc_code: null, parent: null }]),
}))

const wedding = { slug: 'wedding', name: 'Wedding' }
const photography = { slug: 'photography', name: 'Photography' }
const town = { slug: 'kabankalan-city', name: 'City of Kabankalan' }
const guide = (overrides: Partial<AdminGuide> = {}): AdminGuide => ({
  slug: 'choosing', title: 'Choosing a photographer', summary: 'What to ask before you book a photographer.', body: `${'Look at whole albums. '.repeat(8)}`,
  event_type: wedding, category: photography, location: null, published_at: null, updated_at: '2026-12-25T00:00:00Z', ...overrides,
})

describe('guide text', () => {
  it('reads paragraphs, headings and lists, and never HTML', () => {
    expect(guideBlocks('First line\nsame paragraph\n\nSecond <b>one</b>\n## Heading\n- one\n- two\n\nEnd')).toEqual([
      { kind: 'text', text: 'First line same paragraph' }, { kind: 'text', text: 'Second <b>one</b>' }, { kind: 'heading', text: 'Heading' },
      { kind: 'list', items: ['one', 'two'] }, { kind: 'text', text: 'End' },
    ])
  })

  it('leads to the suppliers the guide is about', () => {
    expect(guideSuppliersHref({ category: photography, location: town, event_type: wedding })).toBe('/locations/kabankalan-city/photography?view=suppliers&event=wedding')
    expect(guideSuppliersHref({ category: null, location: null, event_type: null })).toBe('/?view=suppliers')
  })
})

describe('public guides', () => {
  beforeEach(() => auth.fetchMe.mockResolvedValue(null))

  it('links to Guides, Event plans and Full packages only while there is one', async () => {
    const empty = renderRoute('/about')
    expect((await screen.findAllByRole('link', { name: 'Event planner' })).length).toBeGreaterThan(0)
    for (const name of ['Guides', 'Event plans', 'Full packages']) expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
    empty.unmount()

    renderRoute('/about', { hasEventPlans: true, hasFullPackages: true })
    expect(await screen.findByRole('link', { name: 'Event plans' })).toHaveAttribute('href', '/event-plans')
    expect(screen.getAllByRole('link', { name: 'Full packages' })).toHaveLength(2)
  })

  it('lists guides with what they are about', async () => {
    renderRoute('/guides', { hasGuides: true, guides: [guide({ location: town })] })
    expect(await screen.findByRole('link', { name: 'Choosing a photographer' })).toHaveAttribute('href', '/guides/choosing')
    expect(within(screen.getByRole('list', { name: 'About' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Wedding', 'Photography', 'City of Kabankalan'])
    expect(screen.getByRole('link', { name: 'Guides' })).toHaveAttribute('href', '/guides')
  })
})

describe('admin guides', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.fetchMe.mockResolvedValue({ id: '01J0000000000000000000ADMN', name: 'Admin', email: 'admin@example.com', status: 'active', email_verified: true, has_password: true, roles: ['admin'], permissions: ['taxonomy.manage'], created_at: null })
  })

  it('keeps the saved choices when the text is changed, and saves without publishing', async () => {
    const user = userEvent.setup()
    guides.listGuides.mockResolvedValue([guide()])
    renderRoute('/admin/guides')
    await user.click(await screen.findByRole('button', { name: 'Edit Choosing a photographer' }))
    const dialog = await screen.findByRole('dialog')
    await waitFor(() => expect(within(dialog).getByLabelText('Service')).toHaveValue('photography'))
    await user.type(within(dialog).getByLabelText('Title'), ' well')
    await user.click(within(dialog).getByRole('button', { name: 'Save draft' }))
    await waitFor(() => expect(guides.saveGuide).toHaveBeenCalledWith('choosing', { title: 'Choosing a photographer well', summary: guide().summary, body: guide().body }))
  })

  it('asks before publishing, and before typed text is lost', async () => {
    const user = userEvent.setup()
    guides.listGuides.mockResolvedValue([guide()])
    renderRoute('/admin/guides')
    await user.click(await screen.findByRole('button', { name: 'Publish: Choosing a photographer' }))
    expect(guides.saveGuide).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: 'Publish guide' }))
    await waitFor(() => expect(guides.saveGuide).toHaveBeenCalledWith('choosing', { published: true }))

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await user.click(screen.getByRole('button', { name: 'Add guide' }))
    await user.type(await screen.findByLabelText('Title'), 'New')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(confirm).toHaveBeenCalled()
    expect(screen.getByLabelText('Title')).toHaveValue('New')
    confirm.mockRestore()
  })
})

