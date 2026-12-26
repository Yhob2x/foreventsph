import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as contentApi from '@/lib/admin/content-api'
import { ApiError } from '@/lib/api'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof authApi>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/content-api', async (importOriginal) => ({
  ...(await importOriginal<typeof contentApi>()),
  getContentOverview: vi.fn(), getContentOptions: vi.fn(), checkContentData: vi.fn(), listContentSuppliers: vi.fn(), listContent: vi.fn(), createContent: vi.fn(), getContent: vi.fn(), updateContent: vi.fn(),
  refreshContent: vi.fn(), writeCaption: vi.fn(), duplicateContent: vi.fn(), contentStep: vi.fn(), drawContentPreview: vi.fn(), downloadContent: vi.fn(), listContentPhotos: vi.fn(), listContentTemplates: vi.fn(),
}))

const api = vi.mocked(contentApi)
const ID = '01jpost0000000000000000001'
const metric = { key: 'profile_views', label: 'Profile views', help: 'Sum of daily profile views.' }
const options: contentApi.ContentOptions = {
  categories: [{ key: 'marketplace', label: 'Marketplace', description: 'Rankings.' }, { key: 'platform', label: 'About foreventsPh', description: 'News.' }],
  types: [
    { key: 'top_suppliers', label: 'Top suppliers', category: 'marketplace', shape: 'ranking', filters: ['period', 'metric', 'location', 'category', 'size', 'left_out'], starts_empty: false, metrics: [metric, { key: 'inquiries', label: 'Inquiries', help: 'People.' }] },
    { key: 'announcement', label: 'Announcement', category: 'platform', shape: 'message', filters: [], starts_empty: true, metrics: [] },
  ],
  layouts: [
    { key: 'editorial_ranking', shapes: ['ranking'], ratios: ['square', 'story'], photos: 0, fields: ['headline', 'subtitle', 'footer'], sections: [{ key: 'town', label: 'Town of each supplier' }] },
    { key: 'announcement', shapes: ['message'], ratios: ['square'], photos: 1, fields: ['headline', 'subtitle', 'description', 'footer'], sections: [] },
  ],
  ratios: [{ key: 'square', width: 1080, height: 1080 }, { key: 'story', width: 1080, height: 1920 }],
  palettes: [{ key: 'white', label: 'White', paper: '#FFFFFF', ink: '#20231D', accent: '#0F766E' }, { key: 'teal', label: 'Teal', paper: '#0F766E', ink: '#FFFFFF', accent: '#FFFFFF' }],
  typography: [{ key: 'modern', label: 'Modern' }], caption_styles: [{ key: 'professional', label: 'Professional' }, { key: 'friendly', label: 'Friendly' }], milestones: [],
  limits: { headline: 80, subtitle: 120, description: 240, footer: 70, cta: 40, points: 6, point_length: 100 }, sizes: { min: 3, max: 10 },
  locations: [{ slug: 'kabankalan-city', name: 'City of Kabankalan' }], supplier_categories: [], event_types: [],
}
const template: contentApi.ContentTemplate = { id: '01jtemplate000000000000001', name: 'Editorial ranking', description: null, layout: 'editorial_ranking', palette: 'white', typography: 'modern', hidden_sections: [], built_in: true, deleted: false, sample_url: '/sample' }
const facts: contentApi.ContentFacts = {
  shape: 'ranking', ordered: true, basis: 'Ranked by profile views. Not a rating.',
  entries: [{ place: 1, supplier: '01jsupplier000000000000001', name: 'Sample Studio', category: 'Photography', town: 'Kabankalan' }, { place: 2, supplier: '01jsupplier000000000000002', name: 'Sample Kitchen', category: 'Catering', town: null }],
}
const methodology: contentApi.ContentMethodology = { metric: 'Profile views', period: { from: '2027-01-01', to: '2027-01-20', label: '1–20 January 2027' }, compared: 6, tie_break: 'Published first.', generated_at: '2027-01-20T04:00:00Z', record: [{ place: 1, name: 'Sample Studio', value: 40 }] }
const post: contentApi.ContentDetail = {
  id: ID, title: 'January ranking', category: 'marketplace', category_label: 'Marketplace', type: 'top_suppliers', type_label: 'Top suppliers', status: 'generated', ratio: 'square', version: 1, author: 'Ana Admin',
  scheduled_for: null, published_at: null, created_at: '2027-01-20T04:00:00Z', updated_at: null, thumbnail_url: '/thumb', template, filters: {}, photos: [],
  design: { headline: 'Most viewed suppliers', subtitle: '', description: '', footer: 'foreventsPh', cta: '', points: [], palette: 'white', typography: 'modern', hidden: [], photos: [] },
  caption: 'Who did people look at?', caption_style: 'professional', hashtags: ['#foreventsPh'], public_url: 'https://foreventsph.test/', slides: 1, facts, methodology, editable: true, problems: [],
  approved_by: null, approved_at: null, files: [], history: [], publications: [],
}
const approved: contentApi.ContentDetail = {
  ...post, status: 'approved', version: 4, editable: false, approved_by: 'Ana Admin', approved_at: '2027-01-20T05:00:00Z', files: [{ ratio: 'square', slide: 1, width: 1080, height: 1080, size_bytes: 90_000, url: '/image' }],
}

beforeEach(() => {
  dismissToast()
  vi.clearAllMocks()
  URL.createObjectURL = vi.fn(() => 'blob:post')
  URL.revokeObjectURL = vi.fn()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], permissions: [], suppliers: [] }))
  api.getContentOptions.mockResolvedValue(options)
  api.listContentTemplates.mockResolvedValue([template])
  api.checkContentData.mockResolvedValue({ facts, methodology })
  api.getContent.mockResolvedValue(post)
  api.drawContentPreview.mockResolvedValue(new Blob(['x']))
})

describe('new post', () => {
  it('shows the recorded names first, and makes the post from choices only', async () => {
    api.createContent.mockResolvedValue(post)
    renderRoute('/admin/content/new?type=top_suppliers')
    expect(await screen.findByText('Sample Studio')).toBeVisible()
    await userEvent.selectOptions(screen.getByLabelText('Count by'), 'Inquiries')
    await waitFor(() => expect(api.checkContentData).toHaveBeenLastCalledWith('top_suppliers', { metric: 'inquiries' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Leave out Sample Kitchen' }))
    await userEvent.type(screen.getByLabelText('Reason'), 'Closed for January')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Leave out' }))
    const filters = { metric: 'inquiries', left_out: [{ supplier: '01jsupplier000000000000002', reason: 'Closed for January' }] }
    await waitFor(() => expect(api.checkContentData).toHaveBeenLastCalledWith('top_suppliers', filters))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Make the post' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Make the post' }))
    expect(api.createContent).toHaveBeenCalledWith({ type: 'top_suppliers', filters, template: template.id, ratio: 'square' })
  })

  it('says why there is no list instead of making one up', async () => {
    api.checkContentData.mockRejectedValue(new ApiError({ status: 422, code: 'CONTENT_NOT_ENOUGH_DATA', message: 'Only 2 published businesses match this choice.' }))
    renderRoute('/admin/content/new?type=top_suppliers')
    expect(await screen.findByText('Only 2 published businesses match this choice.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Make the post' })).toBeDisabled()
  })

  it('waits for both dates', async () => {
    renderRoute('/admin/content/new?type=top_suppliers')
    await userEvent.selectOptions(await screen.findByLabelText('Period'), 'Choose dates')
    expect(screen.getAllByText('First choose the first and last day.')[0]).toBeVisible()
    expect(screen.getByRole('button', { name: 'Make the post' })).toBeDisabled()
  })
})

describe('editor', () => {
  it('saves the changes with the version, then sends the saved post for review', async () => {
    api.updateContent.mockImplementation((_, input) => Promise.resolve({ ...post, status: 'draft', version: 2, title: input.title, design: input.design, hashtags: input.hashtags }))
    api.contentStep.mockResolvedValue({ ...post, status: 'in_review', version: 3 })
    renderRoute(`/admin/content/posts/${ID}`)
    const headline = await screen.findByLabelText(/^Headline/)
    await userEvent.clear(headline)
    await userEvent.type(headline, 'Profiles people opened')
    await userEvent.click(screen.getByRole('radio', { name: /Teal/ }))
    await userEvent.clear(screen.getByLabelText('Hashtags'))
    await userEvent.type(screen.getByLabelText('Hashtags'), 'Kabankalan, #foreventsPh')
    await userEvent.click(screen.getByRole('button', { name: 'Send for review' }))
    await waitFor(() => expect(api.contentStep).toHaveBeenCalledWith(ID, 'submit', { version: 2 }))
    expect(api.updateContent).toHaveBeenCalledWith(ID, expect.objectContaining({ version: 1, hashtags: ['#Kabankalan', '#foreventsPh'], design: expect.objectContaining({ headline: 'Profiles people opened', palette: 'teal' }) }))
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeVisible()
  })

  it('keeps the text and shows the reason when a claim is refused', async () => {
    api.updateContent.mockRejectedValue(new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Invalid.', details: { 'design.headline': ['"best" is a claim foreventsPh cannot prove.'] } }))
    renderRoute(`/admin/content/posts/${ID}`)
    const headline = await screen.findByLabelText(/^Headline/)
    await userEvent.clear(headline)
    await userEvent.type(headline, 'The best')
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText('"best" is a claim foreventsPh cannot prove.')).toBeVisible()
    expect(headline).toHaveValue('The best')
  })

  it('asks before it replaces the caption', async () => {
    api.writeCaption.mockResolvedValue({ caption: 'Hello there', hashtags: ['#Hi'] })
    renderRoute(`/admin/content/posts/${ID}`)
    await userEvent.selectOptions(await screen.findByLabelText('Style'), 'Friendly')
    expect(api.writeCaption).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Write caption' }))
    await waitFor(() => expect(screen.getByLabelText('Caption')).toHaveValue('Hello there'))
  })
})

describe('approved post', () => {
  it('copies, downloads and records the publication', async () => {
    const user = userEvent.setup()
    api.getContent.mockResolvedValue(approved)
    api.downloadContent.mockResolvedValue(new Blob(['x']))
    api.contentStep.mockResolvedValue({ ...approved, status: 'published', version: 5, publications: [{ channel: 'facebook', method: 'manual', published_at: '2027-01-20T06:00:00Z', url: 'https://www.facebook.com/p/1', by: 'Ana Admin' }] })
    renderRoute(`/admin/content/posts/${ID}`)
    await user.click(await screen.findByRole('button', { name: 'Copy caption with hashtags' }))
    expect(await navigator.clipboard.readText()).toBe('Who did people look at?\n\n#foreventsPh')
    await user.click(screen.getByRole('button', { name: 'Download JPG' }))
    expect(api.downloadContent).toHaveBeenCalledWith(ID, 'square', 1, 'jpg')
    expect(screen.queryByLabelText(/^Headline/)).toBeNull()
    await user.type(screen.getByLabelText('Link of the Facebook post (optional)'), 'https://www.facebook.com/p/1')
    await user.click(screen.getByRole('button', { name: 'Record as published' }))
    expect(api.contentStep).toHaveBeenCalledWith(ID, 'publish', expect.objectContaining({ version: 4, url: 'https://www.facebook.com/p/1' }))
    expect(await screen.findByRole('link', { name: 'Open post' })).toBeVisible()
  })

  it('stops downloads when a business withdrew', async () => {
    api.getContent.mockResolvedValue({ ...approved, problems: ['Sample Studio does not agree to be shown.'] })
    renderRoute(`/admin/content/posts/${ID}`)
    expect(await screen.findByText('Sample Studio does not agree to be shown.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Download PNG' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Record as published' })).toBeDisabled()
  })
})

describe('overview and library', () => {
  it('shows the counts, posts that need attention and the recent posts', async () => {
    api.getContentOverview.mockResolvedValue({
      counts: { total: 3, drafts: 1, in_review: 0, ready: 1, scheduled: 0, published: 1, archived: 0 }, last_generated_at: '2027-01-20T04:00:00Z', recent: [post],
      attention: [{ id: ID, title: 'Old spotlight', status: 'published' }], businesses: { published: 9, agreed: 4 },
    })
    renderRoute('/admin/content')
    expect(await screen.findByRole('link', { name: 'Old spotlight (published)' })).toBeVisible()
    expect(screen.getByText(/4 of 9 published businesses agreed/)).toBeVisible()
    expect(screen.getByRole('row', { name: /January ranking/ })).toHaveTextContent('Generated')
  })

  it('filters the library and archives after a question', async () => {
    api.listContent.mockResolvedValue({ data: [post], meta: { current_page: 1, last_page: 1, per_page: 20, total: 1 } })
    api.contentStep.mockResolvedValue({ ...post, status: 'archived' })
    renderRoute('/admin/content/library')
    await userEvent.click(await screen.findByRole('button', { name: 'Archive January ranking' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Archive' }))
    expect(api.contentStep).toHaveBeenCalledWith(ID, 'archive', { version: 1 })
    await userEvent.click(screen.getByRole('button', { name: 'Ready to publish' }))
    await waitFor(() => expect(api.listContent).toHaveBeenLastCalledWith({ status: 'approved' }, 1))
  })
})
