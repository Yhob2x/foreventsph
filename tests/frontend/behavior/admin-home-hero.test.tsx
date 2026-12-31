import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as heroApi from '@/lib/admin/home-hero-api'
import { getFeed } from '@/lib/public/feed'
import { AdminHomeHeroPage } from '@/pages/admin/home-hero'
import { startTestPages } from '../support/inertia'
import { renderWithQueryClient } from '../support/render-with-providers'

vi.mock('@/lib/admin/home-hero-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/admin/home-hero-api')>()),
  getHomeHero: vi.fn(), saveHeroSlides: vi.fn(), orderHeroPhotos: vi.fn(), addHeroPhoto: vi.fn(), removeHeroPhoto: vi.fn(),
}))
vi.mock('@/lib/public/feed', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/public/feed')>()), getFeed: vi.fn() }))

const api = vi.mocked(heroApi)
const slide = (key: 'welcome' | 'suppliers' | 'planner', title: string) => ({ key, enabled: true, title, accent: '', text: 'Text' })
const hero: heroApi.HomeHeroSettings = {
  slides: [slide('welcome', 'Hello'), slide('suppliers', 'Suppliers'), slide('planner', 'Planner')],
  photos: [{ name: 'a.webp', url: '/a.webp' }, { name: 'b.webp', url: '/b.webp' }], max_photos: 3,
}

describe('admin home hero (WP-9.39)', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(getFeed).mockResolvedValue({ data: [], meta: { next_cursor: null, per_page: 24 } })
    api.getHomeHero.mockResolvedValue(hero)
    startTestPages((url) => ({ component: 'admin/home-hero', url, props: {} }), '/admin/home-hero')
    renderWithQueryClient(<AdminHomeHeroPage />)
  })

  it('previews texts and switches before saving them', async () => {
    const user = userEvent.setup()
    api.saveHeroSlides.mockImplementation(async (slides) => ({ ...hero, slides }))
    const welcome = await screen.findByRole('group', { name: 'Welcome' })
    expect(screen.getByRole('button', { name: 'Save slides' })).toBeDisabled()
    await user.clear(within(welcome).getByLabelText('Headline'))
    await user.type(within(welcome).getByLabelText('Headline'), 'Plan with us')
    await user.click(screen.getByLabelText('Show Suppliers'))
    expect(screen.getByRole('heading', { name: 'Plan with us' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Event planner, 2 of 2' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save slides' }))
    const sent = api.saveHeroSlides.mock.calls[0][0]
    expect(sent.map(({ title, enabled }) => [title, enabled])).toEqual([['Plan with us', true], ['Suppliers', false], ['Planner', true]])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save slides' })).toBeDisabled())
  })

  it('orders, removes and adds photos, never more than there is room for', async () => {
    const user = userEvent.setup()
    api.orderHeroPhotos.mockResolvedValue({ ...hero, photos: [hero.photos[1], hero.photos[0]] })
    api.addHeroPhoto.mockResolvedValue(hero)
    api.removeHeroPhoto.mockResolvedValue({ ...hero, photos: [hero.photos[0]] })
    await user.click(await screen.findByRole('button', { name: 'Move photo 2 earlier' }))
    expect(api.orderHeroPhotos).toHaveBeenCalledWith(['b.webp', 'a.webp'])
    await waitFor(() => expect(screen.getByAltText('Photo 1')).toHaveAttribute('src', '/b.webp'))
    const file = (name: string) => new File(['x'], name, { type: 'image/jpeg' })
    await user.upload(screen.getByLabelText('Photos for the Welcome slide'), [file('1.jpg'), file('2.jpg')])
    await waitFor(() => expect(api.addHeroPhoto).toHaveBeenCalledTimes(1))
    await user.click(await screen.findByRole('button', { name: 'Remove photo 1' }))
    expect(api.removeHeroPhoto).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Remove photo' }))
    await waitFor(() => expect(api.removeHeroPhoto).toHaveBeenCalledWith('a.webp'))
  })
})
