import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ShareCardDialog } from '@/components/supplier/share-card-dialog'
import { ApiError } from '@/lib/api'
import * as discovery from '@/lib/public/discovery'
import * as shareCard from '@/lib/supplier/share-card'

vi.mock('@/lib/public/discovery', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/public/discovery')>()
  return { ...actual, getSupplier: vi.fn() }
})
vi.mock('@/lib/supplier/share-card', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/supplier/share-card')>()
  return { ...actual, fetchShareCard: vi.fn(), downloadBlob: vi.fn() }
})

const item = (id: string, caption: string) => ({ id, type: 'image', caption, alt_text: caption, image_url: `https://example.test/${id}.webp` })
const PHOTO_A = '01jshare00000000000000000a'
const PHOTO_B = '01jshare00000000000000000b'
const sulyap = discovery.supplierSchema.parse({
  slug: 'sulyap-studio', name: 'Sulyap Studio', share_template: 'modern',
  portfolio: [item(PHOTO_A, 'Garden wedding'), item(PHOTO_B, 'Beach debut')],
})

function renderDialog(props: { photo?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onClose = vi.fn()
  render(<QueryClientProvider client={client}><ShareCardDialog slug="sulyap-studio" onClose={onClose} {...props} /></QueryClientProvider>)
  return { onClose }
}

const lastChoice = () => vi.mocked(shareCard.fetchShareCard).mock.calls.at(-1)

describe('Share card dialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(discovery.getSupplier).mockResolvedValue(sulyap)
    vi.mocked(shareCard.fetchShareCard).mockImplementation(async (_choice, format) => new Blob(['card'], { type: format === 'png' ? 'image/png' : 'image/jpeg' }))
    URL.createObjectURL = vi.fn(() => 'blob:card')
    URL.revokeObjectURL = vi.fn()
  })

  it('previews the profile card in the design suggested for the category, and redraws on every choice', async () => {
    const user = userEvent.setup()
    renderDialog()

    expect(await screen.findByRole('heading', { name: 'Share your profile' })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: 'Share card for Sulyap Studio, modern design' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Modern/ })).toBeChecked()
    expect(lastChoice()).toEqual([{ slug: 'sulyap-studio', template: 'modern' }, 'jpg'])

    await user.click(screen.getByRole('radio', { name: /Luxury/ }))
    await waitFor(() => expect(lastChoice()).toEqual([{ slug: 'sulyap-studio', template: 'luxury' }, 'jpg']))

    // The profile card may feature any public photo, or the most liked one.
    expect(screen.getByRole('radio', { name: 'Most liked' })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: 'Beach debut' }))
    await waitFor(() => expect(lastChoice()).toEqual([{ slug: 'sulyap-studio', template: 'luxury', feature: PHOTO_B }, 'jpg']))
  })

  it('shares one work and lets the supplier switch to another', async () => {
    const user = userEvent.setup()
    renderDialog({ photo: PHOTO_A })

    expect(await screen.findByRole('heading', { name: 'Share this work' })).toBeInTheDocument()
    await waitFor(() => expect(lastChoice()).toEqual([{ slug: 'sulyap-studio', template: 'modern', photo: PHOTO_A }, 'jpg']))
    expect(screen.queryByRole('radio', { name: 'Most liked' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'Beach debut' }))
    await waitFor(() => expect(lastChoice()).toEqual([{ slug: 'sulyap-studio', template: 'modern', photo: PHOTO_B }, 'jpg']))
  })

  it('downloads a PNG, copies the share link and posts to Facebook with that link', async () => {
    const user = userEvent.setup()
    renderDialog()
    const link = `${window.location.origin}/share/suppliers/sulyap-studio?template=modern&ref=share-profile`

    await screen.findByRole('img', { name: /Share card for Sulyap Studio/ })
    await user.click(screen.getByRole('button', { name: /Download image/ }))
    await waitFor(() => expect(shareCard.downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'sulyap-studio-profile-modern.png'))
    expect(lastChoice()).toEqual([{ slug: 'sulyap-studio', template: 'modern' }, 'png'])
    expect(await screen.findByText('Image downloaded.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Copy link/ }))
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe(link)

    expect(screen.getByRole('link', { name: 'Post to Facebook' })).toHaveAttribute('href', `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`)
  })

  it('says so when the card cannot be made, and tries again', async () => {
    const user = userEvent.setup()
    vi.mocked(shareCard.fetchShareCard).mockRejectedValueOnce(new ApiError({ status: 500, code: 'SHARE_CARD', message: 'The card could not be made. Try again.' }))
    renderDialog()

    expect(await screen.findByText('The card could not be made. Try again.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Download image/ })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('img', { name: /Share card for Sulyap Studio/ })).toBeInTheDocument()
  })
})

describe('shareCardLink', () => {
  it('carries the supplier\'s choices so the link preview shows the same card', () => {
    expect(shareCard.shareCardLink({ slug: 'a b', template: 'bold', photo: PHOTO_A }))
      .toBe(`${window.location.origin}/share/suppliers/a%20b?photo=${PHOTO_A}&template=bold&ref=share-profile`)
  })
})
