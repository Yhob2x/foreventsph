import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import * as starters from '@/lib/admin/event-plan-starter'
import * as authApi from '@/lib/auth/api'
import { listTaxonomy } from '@/lib/taxonomy/api'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast } from '@/lib/toast'
import { createMe } from '../fixtures/me'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/admin/event-plan-starter', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/admin/event-plan-starter')>()), getStarter: vi.fn(), saveStarter: vi.fn(), resetStarter: vi.fn() }))
vi.mock('@/lib/taxonomy/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/taxonomy/api')>()), listTaxonomy: vi.fn() }))

const starter: starters.Starter = {
  event_type: { slug: 'wedding', name: 'Wedding' }, is_default: true, updated_by: null, updated_at: null,
  tasks: [{ group: 'Papers', title: 'Get the licence', days_before: 60, supplier_category: null }, { group: 'Photos', title: 'Choose a photographer', days_before: 90, supplier_category: 'photography' }],
  milestones: [], budget: [{ name: 'Photos', supplier_category: 'photography' }],
}

beforeEach(() => {
  dismissToast()
  render(<Toaster />)
  vi.clearAllMocks()
  vi.mocked(authApi.fetchMe).mockResolvedValue(createMe({ roles: ['admin'], suppliers: [] }))
  vi.mocked(starters.getStarter).mockResolvedValue(starter)
  vi.mocked(starters.saveStarter).mockImplementation(async (_, lists) => ({ ...starter, ...lists, is_default: false, updated_by: 'Ana' }))
  vi.mocked(starters.resetStarter).mockResolvedValue(starter)
  vi.mocked(listTaxonomy).mockResolvedValue([{ slug: 'photography', name: 'Photography' }] as never)
})

it('adds, changes and removes rows, saves them, and goes back to the standard lists', async () => {
  renderRoute('/admin/taxonomy/event-types/wedding/starter')
  const save = await screen.findByRole('button', { name: 'Save lists' })
  expect(save).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Remove task 1' }))
  await userEvent.click(screen.getByRole('button', { name: 'Add date' }))
  const date = screen.getByRole('group', { name: 'Date 1' })
  await userEvent.type(within(date).getByLabelText('Title'), 'Final fitting')
  await userEvent.clear(within(date).getByLabelText('Days before'))
  await userEvent.type(within(date).getByLabelText('Days before'), '14')
  await userEvent.click(save)
  await waitFor(() => expect(starters.saveStarter).toHaveBeenCalledWith('wedding', {
    tasks: [starter.tasks[1]], milestones: [{ kind: 'milestone', title: 'Final fitting', days_before: 14 }], budget: starter.budget,
  }))
  expect(await screen.findByText('Saved. New plans of this type start with these lists.')).toBeInTheDocument()

  await userEvent.click(screen.getByRole('button', { name: 'Use the standard lists' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Use standard lists' }))
  expect(await screen.findByDisplayValue('Get the licence')).toBeInTheDocument()
  expect(starters.resetStarter).toHaveBeenCalledWith('wedding')
})
