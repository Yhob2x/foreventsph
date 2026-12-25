import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import { ApiError } from '@/lib/api'
import { switchUser } from '@/lib/auth/session'
import * as plans from '@/lib/event-plans'
import * as discovery from '@/lib/public/discovery'
import { createPlan, createPlanSupplier, createTask, createViewerPlan, PLAN_ID, planSupplier } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { createPublishedPlan } from '../fixtures/published-plan'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/event-plans')>()),
  getPlan: vi.fn(), updatePlan: vi.fn(), addPlanItem: vi.fn(), updatePlanItem: vi.fn(), removePlanItem: vi.fn(), reorderPlanItems: vi.fn(),
  updatePlanSupplier: vi.fn(), addPlanSupplier: vi.fn(), getPlanRecommendations: vi.fn(), invitePlanMember: vi.fn(),
  getPlanPublication: vi.fn(), previewPlan: vi.fn(), publishPlan: vi.fn(), unpublishPlan: vi.fn(),
}))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), getSupplier: vi.fn(), submitPublicInquiry: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => []), listEventTypes: vi.fn(async () => []), listLocations: vi.fn(async () => []),
}))

const customer = createMe({ roles: ['customer'], suppliers: [] })
const base = `/account/plans/${PLAN_ID}`
const suggestion = { score: 80, reasons: ['Serves City of Kabankalan'], supplier: { ...planSupplier, slug: 'lens-co', name: 'Lens Co' } }

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn()
  vi.mocked(authApi.fetchMe).mockResolvedValue(customer)
  vi.mocked(plans.getPlan).mockResolvedValue(createPlan())
  vi.mocked(plans.getPlanRecommendations).mockResolvedValue({ data: [{ category: { slug: 'photography', name: 'Photography' }, suggestions: [suggestion], more: false, sponsored: [] }], open_categories: [] })
})

describe('Signing out', () => {
  it('is not undone by the late answer to a change', async () => {
    let answer: (value: plans.Plan) => void = () => {}
    vi.mocked(plans.updatePlanItem).mockReturnValue(new Promise((resolve) => { answer = resolve }))
    const { queryClient, unmount } = renderRoute(`${base}/checklist`)
    await userEvent.click((await screen.findAllByRole('checkbox'))[0])
    await waitFor(() => expect(plans.updatePlanItem).toHaveBeenCalled())
    unmount()
    await switchUser(queryClient, null)
    answer(createPlan())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(queryClient.getQueryData(plans.eventPlanKeys.plan(PLAN_ID))).toBeUndefined()
  })
})

describe('Quick ticks', () => {
  it('keeps the second one when the first one fails', async () => {
    const saved = createPlan({ tasks: createPlan().tasks.map((task, i) => (i === 2 ? { ...task, completed_at: '2026-12-25T08:00:00+08:00' } : task)) })
    let fail: (cause: unknown) => void = () => {}
    let answer: (value: plans.Plan) => void = () => {}
    vi.mocked(plans.updatePlanItem).mockReturnValueOnce(new Promise((_, reject) => { fail = reject })).mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    renderRoute(`${base}/checklist`)
    const boxes = await screen.findAllByRole('checkbox')
    await userEvent.click(boxes[0])
    await userEvent.click(boxes[2])
    // A reload that read the plan before the second tick was stored, and answers after it.
    let reload: (value: plans.Plan) => void = () => {}
    vi.mocked(plans.getPlan).mockReturnValue(new Promise((resolve) => { reload = resolve }))
    await act(async () => fail(new ApiError({ message: 'Server error', status: 500, code: 'SERVER_ERROR' })))
    await waitFor(() => expect(plans.updatePlanItem).toHaveBeenCalledTimes(2))
    await act(async () => answer(saved))
    await act(async () => { reload(createPlan()); await new Promise((resolve) => setTimeout(resolve, 20)) })
    expect(screen.getAllByRole('checkbox')[2]).toBeChecked()
    expect(screen.getAllByRole('checkbox')[0]).not.toBeChecked()
  })
})

describe('Plan overview', () => {
  it('sums up the plan', async () => {
    renderRoute(base)
    expect(await screen.findByRole('heading', { level: 1, name: 'Garden wedding' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Overdue (1)' })).getByText('Book the venue')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Next tasks' })).getByText('Order the cake')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Budget' })).toHaveTextContent('₱95,000')
    const board = screen.getByRole('region', { name: 'Suppliers' })
    for (const text of ['You have a supplier for 1 of 1 service.', 'Florist', 'Bloom Studio', 'Shortlisted', 'No inquiry sent yet']) expect(board).toHaveTextContent(text)
    expect(screen.getByText('Ana Reyes completed the task "Visit the venue"')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Lens Co' })).toHaveAttribute('href', '/suppliers/lens-co')
  })
  it('shows open services apart and links each to its suggestions', async () => {
    const service = { slug: 'catering', name: 'Catering' }
    vi.mocked(plans.getPlan).mockResolvedValue(createPlan({ tasks: [createTask('t1', 'Choose a caterer', { supplier_category: service })], suppliers: [createPlanSupplier(), createPlanSupplier({ id: 'row2', category: service, status: 'rejected' })] }))
    renderRoute(base)
    const board = await screen.findByRole('region', { name: 'Suppliers' })
    expect(board).toHaveTextContent('You have a supplier for 1 of 2 services.')
    expect(within(board).getByRole('link', { name: 'Find a supplier: Catering' })).toHaveAttribute('href', `${base}/recommendations?service=catering`)
  })
  it('keeps budget items without an amount out of the list of costs', async () => {
    const plan = createPlan()
    const empty = { ...plan.budget.items[0], id: 'b2', name: 'Cake', planned_amount: null, quoted_amount: null, actual_amount: null, paid_amount: null, difference: null, payment_status: 'unpaid' as const, is_over: false }
    vi.mocked(plans.getPlan).mockResolvedValue({ ...plan, budget: { ...plan.budget, items: [...plan.budget.items, empty] } })
    renderRoute(`${base}/budget`)
    expect(await screen.findByRole('heading', { name: 'No amount yet' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Edit Cake' }))
    expect(await screen.findByRole('dialog', { name: 'Edit budget item' })).toBeInTheDocument()
  })
  it('credits the plan it was copied from and gives next steps once', async () => {
    vi.mocked(plans.getPlan).mockResolvedValue(createPlan({ event_date: null, days_left: null, source: { title: 'Rustic day', creator_name: 'Cara', slug: 'wedding-plan-abc' } }))
    renderRoute(`${base}?copied=1`)
    const panel = await screen.findByRole('region', { name: 'This plan is yours now' })
    expect(within(panel).getByRole('link', { name: 'Choose a date' })).toHaveAttribute('href', `${base}/settings`)
    expect(within(panel).getByRole('link', { name: 'Check the suppliers' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rustic day' })).toHaveAttribute('href', '/event-plans/wedding-plan-abc')
  })
  it('says when the plan is gone', async () => {
    vi.mocked(plans.getPlan).mockRejectedValue(new ApiError({ message: 'Not found', status: 404, code: 'NOT_FOUND' }))
    renderRoute(base)
    expect(await screen.findByRole('heading', { name: 'Plan not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to my plans' })).toHaveAttribute('href', '/account/plans')
  })
})

describe('Changing a plan', () => {
  it('ticks a task, shows the answer of the server and says so', async () => {
    const done = createPlan({ tasks: [createTask('t1', 'Book the venue', { completed_at: '2026-12-25T08:00:00+08:00' })] })
    vi.mocked(plans.updatePlanItem).mockResolvedValue(done)
    renderRoute(`${base}/checklist`)
    await userEvent.click(await screen.findByRole('checkbox', { name: /Book the venue/ }))
    expect(await screen.findByText('Task done.')).toHaveAttribute('role', 'status')
    expect(plans.updatePlanItem).toHaveBeenCalledWith(PLAN_ID, 'tasks', 't1', { completed: true })
    expect(screen.getByRole('checkbox', { name: /Book the venue/ })).toBeChecked()
  })
  it('sends only the boxes that changed and gives focus back', async () => {
    vi.mocked(plans.updatePlanItem).mockResolvedValue(createPlan())
    renderRoute(`${base}/checklist`)
    const edit = await screen.findByRole('button', { name: 'Edit "Order the cake"' })
    await userEvent.click(edit)
    const dialog = await screen.findByRole('dialog', { name: 'Edit task' })
    await userEvent.type(within(dialog).getByLabelText('Notes (optional)'), 'Three layers')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(plans.updatePlanItem).toHaveBeenCalledWith(PLAN_ID, 'tasks', 't3', { notes: 'Three layers' })
    expect(edit).toHaveFocus()
  })
  it('keeps the dialog open with the reason when a save fails', async () => {
    vi.mocked(plans.addPlanItem).mockRejectedValue(new ApiError({ message: 'A plan can have up to 60 budget items.', status: 409, code: 'PLAN_LIST_FULL' }))
    renderRoute(`${base}/budget`)
    await userEvent.click(await screen.findByRole('button', { name: 'Add item' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.type(within(dialog).getAllByRole('textbox')[0], 'Flowers')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add item' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('up to 60 budget items')
    expect(within(dialog).getAllByRole('textbox')[0]).toHaveValue('Flowers')
  })
  it('ticks tasks at once, keeps the keyboard on them and saves every one', async () => {
    const answers: (() => void)[] = []
    vi.mocked(plans.updatePlanItem).mockImplementation(() => new Promise((resolve) => { answers.push(() => resolve(createPlan())) }))
    renderRoute(`${base}/checklist`)
    const [first, second] = await screen.findAllByRole('checkbox', { checked: false })
    first.focus()
    await userEvent.keyboard(' ')
    expect(first).toBeChecked()
    expect(first).toHaveFocus()
    await userEvent.click(second)
    expect(second).toBeChecked()
    await waitFor(() => expect(answers).toHaveLength(1))
    answers[0]()
    await waitFor(() => expect(answers).toHaveLength(2)) // one after the other
    answers[1]()
    await waitFor(() => expect(second).not.toBeChecked()) // the plan the server answered with
  })
  it('goes to the wrong box after a refused save, and says when an entry is gone', async () => {
    vi.mocked(plans.addPlanItem)
      .mockRejectedValueOnce(new ApiError({ message: 'Invalid', status: 422, code: 'VALIDATION_FAILED', details: { name: ['Write what this amount is for.'] } }))
      .mockRejectedValueOnce(new ApiError({ message: 'The requested resource was not found.', status: 404, code: 'NOT_FOUND' }))
    renderRoute(`${base}/budget`)
    await userEvent.click(await screen.findByRole('button', { name: 'Add item' }))
    const dialog = await screen.findByRole('dialog')
    const name = within(dialog).getAllByRole('textbox')[0]
    await userEvent.type(name, 'Flowers')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add item' }))
    await waitFor(() => expect(name).toHaveFocus())
    const loads = vi.mocked(plans.getPlan).mock.calls.length
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add item' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Someone deleted this')
    await waitFor(() => expect(vi.mocked(plans.getPlan).mock.calls.length).toBeGreaterThan(loads))
  })
  it('shows a refused status change and keeps the saved one', async () => {
    vi.mocked(plans.updatePlanSupplier).mockRejectedValue(new ApiError({ message: 'Try again later.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute(`${base}/suppliers`)
    await userEvent.selectOptions(await screen.findByLabelText('Status of Bloom Studio'), 'selected')
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Try again later.')
    await waitFor(() => expect(screen.getByLabelText('Status of Bloom Studio')).toHaveValue('shortlisted'))
  })
  it('shows the invite link once, for copying', async () => {
    vi.mocked(plans.invitePlanMember).mockResolvedValue({ data: createPlan(), invite_url: 'https://example.test/event-plans/invite/abc' })
    renderRoute(`${base}/people`)
    await userEvent.type(await screen.findByLabelText('Their Google email'), 'ana@example.test')
    await userEvent.click(screen.getByRole('button', { name: 'Make link' }))
    expect(await screen.findByLabelText('Link for ana@example.test')).toHaveValue('https://example.test/event-plans/invite/abc')
  })
})

describe('Messaging a supplier from a plan', () => {
  it('fills in the event, not the budget, and links the inquiry to the plan', async () => {
    vi.mocked(discovery.getSupplier).mockResolvedValue({ ...planSupplier, inquiry_consent: 'I agree, {supplier_name}.' })
    vi.mocked(discovery.submitPublicInquiry).mockResolvedValue({ id: '01JFG8Z0Q5T7N4W3K2H1M9P6RX', saved: true, spam_flagged: false, supplier_name: 'Bloom Studio', messenger_url: 'https://m.me/bloom' })
    vi.spyOn(window, 'open').mockReturnValue(null)
    renderRoute(`${base}/suppliers`)
    await userEvent.click(await screen.findByRole('button', { name: 'Message Bloom Studio' }))
    const dialog = await screen.findByRole('dialog', { name: 'Message Bloom Studio' }, { timeout: 5000 })
    // The supplier lists neither weddings nor this town: the plan's own values can still be sent.
    expect(within(dialog).getByLabelText('Event type')).toHaveValue('wedding')
    expect(within(dialog).getByLabelText('Event location')).toHaveValue('kabankalan-city')
    expect(within(dialog).getByLabelText('Event date')).toHaveValue('2099-06-12')
    expect(within(dialog).getByLabelText('Estimated guests')).toHaveValue(100)
    expect(within(dialog).getByLabelText('Estimated budget (PHP)')).toHaveValue(null)
    await userEvent.click(within(dialog).getByRole('checkbox'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save and open Messenger' }))
    await waitFor(() => expect(discovery.submitPublicInquiry).toHaveBeenCalledWith('bloom-studio', expect.objectContaining({ event_plan: PLAN_ID, event_type: 'wedding' })))
    expect(vi.mocked(discovery.submitPublicInquiry).mock.calls[0][1]).not.toHaveProperty('budget')
  })
})

describe('Roles', () => {
  it.each(['', '/checklist', '/budget', '/suppliers', '/recommendations', '/inspiration', '/timeline', '/people'])('gives a viewer no way to change the plan (%s)', async (tab) => {
    vi.mocked(plans.getPlan).mockResolvedValue(createViewerPlan())
    renderRoute(`${base}${tab}`)
    await screen.findByRole('heading', { level: 1, name: 'Garden wedding' })
    if (tab === '' || tab === '/recommendations') await screen.findAllByText('Lens Co')
    const panel = screen.getByRole('navigation', { name: 'Plan sections' }).closest('section')!
    expect(within(panel).queryByRole('button', { name: /^(add|edit|remove|delete|save|replace|message|change order|make link|move|set)/i })).not.toBeInTheDocument()
    within(panel).queryAllByRole('checkbox').forEach((box) => expect(box).toBeDisabled())
    expect(within(panel).queryByRole('combobox', { name: /status of|may do/i })).not.toBeInTheDocument()
    expect(within(panel).queryByRole('link', { name: /^(settings|share)$/i })).not.toBeInTheDocument()
    expect(panel).not.toHaveTextContent('95,000')
  })
  it.each([['viewer', 'settings'], ['editor', 'publish']] as const)('does not open %s → %s by address', async (role, tab) => {
    vi.mocked(plans.getPlan).mockResolvedValue(createPlan({ role }))
    renderRoute(`${base}/${tab}`)
    expect(await screen.findByText(/can open this page/)).toBeInTheDocument()
    expect(plans.getPlanPublication).not.toHaveBeenCalled()
  })
})

describe('Sharing a plan', () => {
  const state: plans.PlanPublication = { state: 'private', hidden_reason: null, slug: null, live_version: null, published_at: null, review: null, copies: 0, views: 0, suspended: false }
  const live: plans.PlanPublication = { ...state, state: 'public', slug: 'wedding-plan-abc', live_version: 1, published_at: '2026-12-25T08:00:00+08:00' }
  const preview = (key: string, overrides = {}) => ({ ...createPublishedPlan(overrides), location: null, preview_key: key })
  const open = async () => {
    renderRoute(`${base}/publish`)
    await userEvent.click(await screen.findByRole('button', { name: 'See what people will see' }))
    return screen.findByRole('region', { name: 'Preview' })
  }
  beforeEach(() => {
    vi.mocked(plans.getPlanPublication).mockResolvedValue(state)
    vi.mocked(plans.previewPlan).mockResolvedValue(preview('key-1'))
  })

  it('publishes exactly what was previewed, after a yes', async () => {
    vi.mocked(plans.publishPlan).mockResolvedValue(live)
    const shown = await open()
    await userEvent.click(within(shown).getByRole('button', { name: 'Publish' }))
    expect(plans.publishPlan).not.toHaveBeenCalled()
    await userEvent.click(within(shown).getByRole('checkbox', { name: /I agree to share/ }))
    await userEvent.click(within(shown).getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Your plan is public. People can find it in Discover Event Plans.')).toBeInTheDocument()
    expect(plans.publishPlan).toHaveBeenCalledWith(PLAN_ID, { creator_name: 'Bea', include_budget: false, include_suppliers: true, include_inspiration: true, cover: null, visibility: 'public', consent: true, preview_key: 'key-1' })
  })
  it('sends a double click once', async () => {
    vi.mocked(plans.publishPlan).mockResolvedValue(live)
    const shown = await open()
    expect(within(shown).getByRole('heading', { name: 'Preview' })).toHaveFocus()
    await userEvent.click(within(shown).getByRole('checkbox', { name: /I agree to share/ }))
    const form = within(shown).getByRole('button', { name: 'Publish' }).closest('form')!
    act(() => { form.requestSubmit(); form.requestSubmit() })
    expect(await screen.findByText('Your plan is public. People can find it in Discover Event Plans.')).toBeInTheDocument()
    expect(plans.publishPlan).toHaveBeenCalledTimes(1)
  })
  it('sends a plan that was taken down for review', async () => {
    const hidden: plans.PlanPublication = { ...state, state: 'hidden', hidden_reason: 'Copied photos' }
    vi.mocked(plans.getPlanPublication).mockResolvedValue(hidden)
    vi.mocked(plans.publishPlan).mockResolvedValue({ ...hidden, review: { version: 2, status: 'pending', submitted_at: '2026-12-25T08:00:00+08:00', reason: null } })
    const shown = await open()
    await userEvent.click(within(shown).getByRole('checkbox', { name: /I agree to share/ }))
    await userEvent.click(within(shown).getByRole('button', { name: 'Send for review' }))
    expect(await screen.findByText('Sent. We tell you when an admin has checked it.')).toBeInTheDocument()
    expect(screen.getByText('Waiting for review.')).toBeInTheDocument()
  })
  it('says why an admin took the plan down', async () => {
    vi.mocked(plans.getPlanPublication).mockResolvedValue({ ...state, state: 'hidden', hidden_reason: 'Copied photos' })
    renderRoute(`${base}/publish`)
    expect(await screen.findByText('Copied photos')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Stop sharing|Withdraw/ })).not.toBeInTheDocument()
  })
  it('lets the owner withdraw a new version of a plan that was taken down', async () => {
    vi.mocked(plans.getPlanPublication).mockResolvedValue({ ...state, state: 'hidden', hidden_reason: 'Copied photos', review: { version: 2, status: 'pending', submitted_at: '2026-12-25T08:00:00+08:00', reason: null } })
    renderRoute(`${base}/publish`)
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw from review' }))
    expect(await screen.findByRole('dialog', { name: 'Withdraw from review?' })).toBeInTheDocument()
  })
  it('keeps the keyboard on the button when sending fails, also the second time', async () => {
    vi.mocked(plans.publishPlan).mockRejectedValue(new ApiError({ message: 'Try again later.', status: 500, code: 'SERVER_ERROR' }))
    const shown = await open()
    await userEvent.click(within(shown).getByRole('checkbox', { name: /I agree to share/ }))
    const send = within(shown).getByRole('button', { name: 'Publish' })
    for (const times of [1, 2]) {
      await userEvent.click(send)
      await waitFor(() => expect(plans.publishPlan).toHaveBeenCalledTimes(times))
      expect(await screen.findByRole('alert')).toBeInTheDocument()
      expect(send).toHaveFocus()
    }
  })
  it('asks for a new preview after any other choice', async () => {
    await open()
    await userEvent.click(screen.getByRole('checkbox', { name: /Planned budget/ }))
    expect(screen.queryByRole('region', { name: 'Preview' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()
  })
  it('drops a preview that arrives after the choices changed', async () => {
    let answer: (value: plans.PlanPreview) => void = () => {}
    vi.mocked(plans.previewPlan).mockReturnValue(new Promise((resolve) => { answer = resolve }))
    renderRoute(`${base}/publish`)
    await userEvent.click(await screen.findByRole('button', { name: 'See what people will see' }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Planned budget/ }))
    answer(preview('old'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'See what people will see' })).toHaveAttribute('aria-disabled', 'false'))
    expect(screen.queryByRole('region', { name: 'Preview' })).not.toBeInTheDocument()
  })
  it('shows a new preview and takes back the yes when the plan changed meanwhile', async () => {
    const message = 'The plan changed after your preview. Check the new preview before you publish.'
    vi.mocked(plans.publishPlan).mockRejectedValueOnce(new ApiError({ message, status: 409, code: 'PLAN_CHANGED' })).mockResolvedValueOnce(state)
    const shown = await open()
    vi.mocked(plans.previewPlan).mockResolvedValue(preview('key-2', { title: 'Beach wedding' }))
    await userEvent.click(within(shown).getByRole('checkbox', { name: /I agree to share/ }))
    await userEvent.click(within(shown).getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Beach wedding')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    const agree = screen.getByRole('checkbox', { name: /I agree to share/ })
    expect(agree).not.toBeChecked()
    await userEvent.click(agree)
    await userEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(plans.publishPlan).toHaveBeenLastCalledWith(PLAN_ID, expect.objectContaining({ preview_key: 'key-2' })))
  })
  it('stops sharing after asking', async () => {
    vi.mocked(plans.getPlanPublication).mockResolvedValue({ ...state, state: 'unlisted', slug: 'wedding-plan-abc', live_version: 1, published_at: '2026-12-25T08:00:00+08:00' })
    vi.mocked(plans.unpublishPlan).mockResolvedValue(state)
    renderRoute(`${base}/publish`)
    await userEvent.click(await screen.findByRole('button', { name: 'Stop sharing' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Stop sharing' }))
    expect(await screen.findByText('Your plan is no longer shared.')).toBeInTheDocument()
  })
})

it('compares two suppliers side by side, with what they offer', async () => {
  vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({ slug: 'lens-co', name: 'Lens Co', packages: [{ name: 'Full day', price_type: 'fixed', price_from: '18000.00' }] }))
  vi.mocked(plans.getPlan).mockResolvedValue(createPlan({ suppliers: [createPlanSupplier(), createPlanSupplier({ id: 'row2', supplier: suggestion.supplier })] }))
  renderRoute(`${base}/suppliers`)
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Compare Bloom Studio' }))
  await userEvent.click(screen.getByRole('checkbox', { name: 'Compare Lens Co' }))
  expect(within(screen.getByRole('table')).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(expect.arrayContaining(['Bloom Studio', 'Lens Co']))
  expect(await within(screen.getByRole('table')).findAllByText('Full day')).toHaveLength(2)
})
