import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AvailabilityCalendar } from '@/components/supplier/availability-calendar'
import { ApiError } from '@/lib/api'
import * as authApi from '@/lib/auth/api'
import { datesBetween, manilaToday } from '@/lib/availability'
import * as discovery from '@/lib/public/discovery'
import * as supplierApi from '@/lib/supplier/api'
import * as taxonomy from '@/lib/taxonomy/public'
import { toast } from '@/lib/toast'
import { createBusiness } from '../fixtures/business'
import { renderRoute, renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/toast', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/toast')>()), toast: vi.fn() }))
vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn(async () => null) }))
vi.mock('@/lib/supplier/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/supplier/api')>()), getAvailability: vi.fn(), setAvailability: vi.fn(), bookDate: vi.fn(), setEventsPerDay: vi.fn() }))
vi.mock('@/lib/public/discovery', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/discovery')>()), listSuppliers: vi.fn(), getSupplier: vi.fn(), getSupplierCalendar: vi.fn(), getAvailabilityOn: vi.fn(async () => 'limited') }))
vi.mock('@/lib/public/featured', () => ({ getFeatured: vi.fn(async () => []) }))
vi.mock('@/lib/public/search', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/search')>()), getAlternatives: vi.fn(async () => ({ relaxed: null, query: {}, total: 0, suppliers: [], related_categories: [] })) }))
vi.mock('@/lib/taxonomy/public', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/taxonomy/public')>()),
  listCategories: vi.fn(async () => [{ slug: 'photography', name: 'Photography', published_supplier_count: 1 }]),
  listLocations: vi.fn(async () => [{ slug: 'kabankalan-city', name: 'Kabankalan City', type: 'city' }]),
  listEventTypes: vi.fn(async () => [{ slug: 'wedding', name: 'Wedding' }]),
}))

const api = vi.mocked(supplierApi)
const year = Number(manilaToday().slice(0, 4)) + 1
const date = `${year}-03-15`
const day = (number: number, status: supplierApi.CalendarDay['status'], private_notes: string | null = null) => ({ date: `${year}-03-${number}`, status, private_notes, bookings: 0, from_bookings: 'available' as const })
const calendar = (dates: supplierApi.CalendarDay[], events_per_day: number | null = null) => ({ events_per_day, dates })
const cell = (number: number) => screen.getByRole('button', { name: new RegExp(`\\b${number} March ${year}|March ${number}, ${year}`) })

describe('dates', () => {
  it('lists only the chosen weekdays, over a month and a leap day', () => {
    expect(datesBetween('2028-02-26', '2028-03-05', [0, 6])).toEqual(['2028-02-26', '2028-02-27', '2028-03-04', '2028-03-05'])
    expect(datesBetween('2028-02-28', '2028-03-01', [0, 1, 2, 3, 4, 5, 6])).toEqual(['2028-02-28', '2028-02-29', '2028-03-01'])
  })

  it('takes today from Manila', () => {
    vi.useFakeTimers({ now: new Date('2027-01-20T17:00:00Z'), toFake: ['Date'] })
    expect(manilaToday()).toBe('2027-01-21')
    vi.useRealTimers()
  })
})

describe('the supplier calendar (WP-9.50)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getAvailability.mockResolvedValue(calendar([day(20, 'unavailable', 'Reyes wedding'), day(21, 'available')]))
    api.setAvailability.mockResolvedValue(calendar([]))
  })
  const open = async (locked = false) => {
    renderWithQueryClient(<AvailabilityCalendar business={createBusiness()} locked={locked} />)
    await userEvent.selectOptions(await screen.findByLabelText('Year'), String(year))
    await userEvent.selectOptions(screen.getByLabelText('Month'), 'March')
  }

  it('sets one date with a note in two presses, without a question', async () => {
    await open()
    expect(cell(15)).toHaveAccessibleName(/Not set$/)
    expect(cell(20)).toHaveAccessibleName(/Unavailable, has a note$/)
    await userEvent.click(cell(15))
    await userEvent.type(screen.getByLabelText('Private note (optional)'), 'Cruz debut')
    await userEvent.click(within(screen.getByRole('group', { name: 'Set to' })).getByRole('button', { name: 'Limited' }))
    expect(api.setAvailability).toHaveBeenCalledWith(expect.any(String), { dates: [date], status: 'limited', private_notes: 'Cruz debut' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Set to' })).not.toBeInTheDocument())
    expect(screen.getByRole('heading', { name: 'Press a date to set it' })).toHaveFocus()
  })

  it('forgets a refused booking once the date is set', async () => {
    api.getAvailability.mockResolvedValue(calendar([], 3))
    api.bookDate.mockRejectedValue(new ApiError({ message: 'This date is already full.', status: 409, code: 'DATE_FULL' }))
    await open()
    await userEvent.click(cell(15))
    await userEvent.click(screen.getByRole('button', { name: 'Add one booking' }))
    expect(await screen.findByText('This date is already full.')).toBeInTheDocument()
    await userEvent.click(within(screen.getByRole('group', { name: 'Set to' })).getByRole('button', { name: 'Limited' }))
    await waitFor(() => expect(screen.queryByText('This date is already full.')).not.toBeInTheDocument())
  })

  it('asks before changing many dates, and blocked ones stay unless the supplier says so', async () => {
    await open()
    fireEvent.change(screen.getByLabelText('First date'), { target: { value: `${year}-03-19` } })
    fireEvent.change(screen.getByLabelText('Last date'), { target: { value: `${year}-03-22` } })
    await userEvent.click(screen.getByRole('button', { name: 'Choose 4 dates' }))
    const set = () => within(screen.getByRole('group', { name: 'Set to' })).getByRole('button', { name: 'Available' })
    await userEvent.click(set())
    expect(api.setAvailability).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: 'Set 3 dates to available?' })
    expect(dialog).toHaveTextContent('1 of them is marked unavailable and will stay that way.')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save dates' }))
    const dates = [19, 20, 21, 22].map((n) => `${year}-03-${n}`)
    expect(api.setAvailability).toHaveBeenCalledWith(expect.any(String), { dates, status: 'available', keep_unavailable: true })
    expect(vi.mocked(toast)).toHaveBeenCalledWith('Saved as available: 3 dates.')
  })

  it('says why a range gives no dates', async () => {
    await open()
    fireEvent.change(screen.getByLabelText('First date'), { target: { value: `${year}-03-22` } })
    fireEvent.change(screen.getByLabelText('Last date'), { target: { value: `${year}-03-19` } })
    expect(screen.getByText('The last date is before the first date.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Last date'), { target: { value: `${year}-03-22` } })
    expect(screen.queryByText('The last date is before the first date.')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: new Date(`${year}-03-22T12:00`).getDay() % 6 === 0 ? 'Monday to Friday' : 'Weekends' }))
    expect(screen.getByText('None of the chosen days falls between these dates.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Choose dates' })).toBeDisabled()
  })

  it('clears dates after a question', async () => {
    await open()
    for (const number of [20, 21]) await userEvent.click(cell(number))
    await userEvent.click(screen.getByRole('button', { name: 'Clear these dates' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear dates' }))
    expect(api.setAvailability).toHaveBeenCalledWith(expect.any(String), { dates: [`${year}-03-20`, `${year}-03-21`], status: null })
  })

  it('keeps the choice and says why when saving fails', async () => {
    api.setAvailability.mockRejectedValue(new ApiError({ message: 'Could not save.', status: 500, code: 'SERVER_ERROR' }))
    await open()
    await userEvent.click(cell(15))
    await userEvent.click(within(screen.getByRole('group', { name: 'Set to' })).getByRole('button', { name: 'Available' }))
    expect(await screen.findByText('Could not save.')).toBeInTheDocument()
    expect(cell(15)).toHaveAttribute('aria-pressed', 'true')
  })

  it('counts bookings on a date and does not offer more than they allow', async () => {
    const booked = (bookings: number, status: supplierApi.CalendarDay['status']) => calendar([{ ...day(20, status), bookings, from_bookings: status }], 3)
    api.getAvailability.mockResolvedValue(booked(2, 'limited'))
    api.bookDate.mockResolvedValue(booked(3, 'unavailable'))
    await open()
    expect(cell(20)).toHaveAccessibleName(/Limited availability, 2 of 3 booked$/)
    await userEvent.click(cell(20))
    const status = (name: string) => within(screen.getByRole('group', { name: 'Set to' })).getByRole('button', { name })
    expect(status('Available')).toBeDisabled()
    expect(status('Unavailable')).toBeEnabled()
    await userEvent.type(screen.getByLabelText('Private note (optional)'), 'Cruz debut')
    await userEvent.click(screen.getByRole('button', { name: 'Add one booking' }))
    expect(api.bookDate).toHaveBeenCalledWith(expect.any(String), { date: `${year}-03-20`, change: 1, private_notes: 'Cruz debut' })
    await waitFor(() => expect(screen.getByRole('group', { name: 'Bookings' })).toHaveTextContent('3 of 3'))
    const add = screen.getByRole('button', { name: 'Add one booking' })
    expect(add).toHaveAttribute('aria-disabled', 'true')
    expect(add).toHaveFocus()
    await userEvent.click(add)
    expect(api.bookDate).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/^This date is full/)).toBeInTheDocument()
    // Clearing would lose the bookings, so it asks, also for one date.
    await userEvent.click(screen.getByRole('button', { name: 'Clear this date' }))
    expect(api.setAvailability).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toHaveTextContent('Notes and bookings on them are deleted.')
  })

  it('says which dates of a big change are too booked for it', async () => {
    api.getAvailability.mockResolvedValue(calendar([{ ...day(20, 'unavailable'), bookings: 3, from_bookings: 'unavailable' }, day(21, 'unavailable')], 3))
    await open()
    for (const number of [20, 21, 22]) await userEvent.click(cell(number))
    await userEvent.click(within(screen.getByRole('group', { name: 'Set to' })).getByRole('button', { name: 'Available' }))
    const dialog = screen.getByRole('dialog', { name: 'Set 1 date to available?' })
    expect(dialog).toHaveTextContent('1 date is too booked for this and will not change.')
    expect(dialog).toHaveTextContent('1 of them is marked unavailable and will stay that way.')
  })

  it('takes how many events fit in a day, and stops counting', async () => {
    api.setEventsPerDay.mockResolvedValueOnce(calendar([], 5)).mockResolvedValueOnce(calendar([]))
    await open()
    await userEvent.type(screen.getByLabelText('Events per day'), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(api.setEventsPerDay).toHaveBeenLastCalledWith(expect.any(String), 5)
    expect(await screen.findByText('Events per day: up to 5')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Stop counting' }))
    expect(api.setEventsPerDay).toHaveBeenLastCalledWith(expect.any(String), null)
  })

  it('only shows the calendar to someone who may not change it', async () => {
    await open(true)
    expect(cell(15)).toBeDisabled()
    expect(screen.queryByText('Choose many dates')).not.toBeInTheDocument()
  })
})

describe('the calendar on a public profile (WP-9.51)', () => {
  const profile = (extra: object) => vi.mocked(discovery.getSupplier).mockResolvedValue(discovery.supplierSchema.parse({ slug: 'bloom', name: 'Bloom', contact: { messenger_url: 'https://m.me/bloom' }, inquiry_consent: 'I agree.', ...extra }))
  beforeEach(() => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(discovery.getSupplierCalendar).mockImplementation(async (_slug, month) => month === `${year}-03` ? [{ date, status: 'limited' }] : [])
  })

  it('shows each date and starts a message with the pressed one, also after another was pressed', async () => {
    profile({})
    renderRoute('/suppliers/bloom?tab=calendar')
    await userEvent.selectOptions(await screen.findByLabelText('Year'), String(year))
    await userEvent.selectOptions(screen.getByLabelText('Month'), 'March')
    await waitFor(() => expect(cell(15)).toHaveAccessibleName(/Limited availability$/))
    expect(cell(16)).toHaveAccessibleName(/Not confirmed$/)
    for (const number of [16, 15]) {
      await userEvent.click(cell(number))
      const input = await screen.findByLabelText(/^Event date/)
      expect(input).toHaveValue(`${year}-03-${number}`)
      await userEvent.type(screen.getByLabelText(/^Your name/), 'A') // saved as a draft, with its date
      await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    }
  })

  it('shows the calendar of a supplier that never marked a date, and its dates can be asked about', async () => {
    vi.mocked(discovery.getSupplierCalendar).mockResolvedValue([])
    profile({})
    renderRoute('/suppliers/bloom')
    await userEvent.click(await screen.findByRole('tab', { name: 'Calendar' }))
    await userEvent.selectOptions(await screen.findByLabelText('Year'), String(year))
    await userEvent.selectOptions(screen.getByLabelText('Month'), 'March')
    await waitFor(() => expect(cell(15)).toHaveAccessibleName(/Not confirmed$/))
    await userEvent.click(cell(15))
    expect(await screen.findByLabelText(/^Event date/)).toHaveValue(date)
  })
})

describe('searching by date (WP-9.50)', () => {
  const list = vi.mocked(discovery.listSuppliers)
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    const supplier = discovery.supplierSchema.parse({ slug: 'bloom', name: 'Bloom', availability: 'not_set', contact: {} })
    list.mockResolvedValue({ data: [supplier], meta: { current_page: 1, last_page: 1, per_page: 12, total: 1 } })
  })
  const asked = () => list.mock.calls.at(-1)?.[0]

  it('searches date, service and town together, then by status', async () => {
    renderRoute('/?view=suppliers')
    await screen.findByRole('option', { name: 'Kabankalan City' })
    const now = () => within(screen.getByRole('form', { name: 'Search by event date' }))
    await userEvent.selectOptions(now().getByLabelText('Supplier'), 'photography')
    await userEvent.selectOptions(now().getByLabelText('Town'), 'kabankalan-city')
    fireEvent.change(now().getByLabelText('Event date'), { target: { value: date } })
    await userEvent.click(now().getByRole('button', { name: 'Check date' }))
    await waitFor(() => expect(asked()).toMatchObject({ date, category: 'photography', location: 'kabankalan-city' }))
    expect(asked()?.availability).toBeUndefined()
    expect(await screen.findByText(/^Showing availability for/)).toHaveTextContent(String(year))
    expect(screen.getByText(/^Showing availability for/)).toHaveFocus()
    expect(await screen.findByText('Availability not confirmed')).toBeInTheDocument()

    await userEvent.click(within(screen.getByRole('navigation', { name: 'Availability' })).getByRole('link', { name: 'Available' }))
    await waitFor(() => expect(asked()).toMatchObject({ date, availability: 'available', category: 'photography' }))
    // Without the date a status means nothing, so both go.
    await userEvent.click(screen.getByRole('button', { name: /^Remove filter: Available on/ }))
    await waitFor(() => expect(asked()?.date).toBeUndefined())
    expect(asked()?.availability).toBeUndefined()
    expect(screen.getByRole('button', { name: /^Remove filter: Serves/ })).toHaveFocus()
  })

  it('goes to the answer when nothing changed', async () => {
    renderRoute(`/?view=suppliers&date=${date}`)
    await screen.findByRole('option', { name: 'Kabankalan City' })
    await userEvent.click(within(screen.getByRole('form', { name: 'Search by event date' })).getByRole('button', { name: 'Check date' }))
    expect(screen.getByText(/^Showing availability for/)).toHaveFocus()
  })

  it('keeps the filters in use when a list did not load', async () => {
    vi.mocked(taxonomy.listLocations).mockRejectedValueOnce(new ApiError({ message: 'No.', status: 500, code: 'SERVER_ERROR' }))
    renderRoute('/?view=suppliers&location=kabankalan-city')
    const now = () => within(screen.getByRole('form', { name: 'Search by event date' }))
    fireEvent.change(await waitFor(() => now().getByLabelText('Event date')), { target: { value: date } })
    await userEvent.click(now().getByRole('button', { name: 'Check date' }))
    await waitFor(() => expect(asked()).toMatchObject({ date, location: 'kabankalan-city' }))
  })

  it('keeps what was typed while a list is still loading', async () => {
    let arrive = (_: Awaited<ReturnType<typeof taxonomy.listLocations>>) => {}
    vi.mocked(taxonomy.listLocations).mockReturnValueOnce(new Promise((resolve) => { arrive = resolve }))
    renderRoute('/?view=suppliers&location=kabankalan-city')
    const now = () => within(screen.getByRole('form', { name: 'Search by event date' }))
    await waitFor(() => expect(now().getByRole('option', { name: 'Photography' })).toBeInTheDocument())
    await userEvent.selectOptions(now().getByLabelText('Supplier'), 'photography')
    fireEvent.change(now().getByLabelText('Event date'), { target: { value: date } })
    arrive([{ slug: 'kabankalan-city', name: 'Kabankalan City', type: 'city', psgc_code: null }])
    await waitFor(() => expect(now().getByLabelText('Town')).toHaveValue('kabankalan-city'))
    expect(now().getByLabelText('Event date')).toHaveValue(date)
    expect(now().getByLabelText('Supplier')).toHaveValue('photography')
  })

  it('ignores a date that is over and a status without a date', async () => {
    renderRoute('/?view=suppliers&date=2020-03-15&availability=available')
    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(asked()).toMatchObject({ date: undefined })
    expect(asked()?.availability).toBeUndefined()
  })
})
