import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ItemDialog } from '@/components/planner/item-dialog'
import * as authApi from '@/lib/auth/api'
import * as plans from '@/lib/event-plans'
import { listEventTypes, listLocations } from '@/lib/taxonomy/public'
import { createPlan, PLAN_ID } from '../fixtures/event-plan'
import { createMe } from '../fixtures/me'
import { renderRoute, renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/event-plans', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/event-plans')>()), getPlan: vi.fn(), updatePlan: vi.fn() }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()), listCategories: vi.fn(async () => []), listEventTypes: vi.fn(), listLocations: vi.fn() }))

const town = { slug: 'kabankalan-city', name: 'City of Kabankalan' }
const plan = createPlan({ location: town, guest_count: 100, setting: 'indoor', colors: ['#0f766e'] })
const settings = `/account/plans/${PLAN_ID}/settings`
const retype = async (label: RegExp, text: string) => {
  const box = await screen.findByLabelText(label)
  await userEvent.clear(box)
  await userEvent.type(box, text)
}
const save = () => userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

beforeEach(() => {
  vi.clearAllMocks()
  window.scrollTo = vi.fn()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['customer'], suppliers: [] }))
  vi.mocked(plans.getPlan).mockResolvedValue(plan)
  vi.mocked(plans.updatePlan).mockResolvedValue(plan)
  vi.mocked(listEventTypes).mockResolvedValue([])
  vi.mocked(listLocations).mockResolvedValue([])
})

describe('Plan settings', () => {
  it('keeps the town when the list of towns did not load', async () => {
    vi.mocked(listLocations).mockRejectedValue(new Error('offline'))
    renderRoute(settings)
    await retype(/Plan name/, 'New name')
    expect(screen.getByLabelText('Town or city')).toHaveDisplayValue('City of Kabankalan')
    await save()
    await waitFor(() => expect(plans.updatePlan).toHaveBeenCalledWith(PLAN_ID, { title: 'New name' }))
  })

  it('sends only what this person changed after someone else changed the plan', async () => {
    // The answer to the first save carries another member's new setting and colors.
    vi.mocked(plans.updatePlan).mockResolvedValue({ ...plan, title: 'New name', setting: 'outdoor', colors: ['#aa0000'] })
    renderRoute(settings)
    await retype(/Plan name/, 'New name')
    await save()
    await screen.findByText('Plan saved.')
    await retype(/^Guests/, '120')
    await save()
    await waitFor(() => expect(plans.updatePlan).toHaveBeenLastCalledWith(PLAN_ID, { guest_count: 120 }))
  })

  it('changes the event type', async () => {
    vi.mocked(listEventTypes).mockResolvedValue([{ ...plan.event_type }, { slug: 'birthday', name: 'Birthday' }] as Awaited<ReturnType<typeof listEventTypes>>)
    renderRoute(settings)
    await screen.findByRole('option', { name: 'Birthday' })
    await userEvent.selectOptions(screen.getByLabelText('Event type'), 'birthday')
    await save()
    await waitFor(() => expect(plans.updatePlan).toHaveBeenCalledWith(PLAN_ID, { event_type: 'birthday' }))
  })
})

describe('Item dialog', () => {
  const fields = [{ name: 'title', label: 'Title', required: true }, { name: 'note', label: 'Note', type: 'textarea' as const }, { name: 'kind', label: 'Kind', type: 'select' as const, options: [{ value: 'a', label: 'A' }] }]

  it('asks before typed text is lost, and stays open', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const onClose = vi.fn()
    renderWithQueryClient(<ItemDialog title="Add note" fields={fields} isNew onSubmit={vi.fn()} onClose={onClose} />)
    await userEvent.type(screen.getByLabelText('Note'), 'A long note')
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(onClose).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
    confirm.mockRestore()
  })

  it('closes at once when nothing was typed', async () => {
    const confirm = vi.spyOn(window, 'confirm')
    const onClose = vi.fn()
    renderWithQueryClient(<ItemDialog title="Add note" fields={fields} isNew onSubmit={vi.fn()} onClose={onClose} />)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledOnce()
    expect(confirm).not.toHaveBeenCalled()
    confirm.mockRestore()
  })
})
