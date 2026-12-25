import { ApiError } from '@/lib/api'

/** Card designs (App\Enums\ShareCardTemplate); the server draws them. */
export const SHARE_TEMPLATES = [
  { key: 'editorial', label: 'Editorial', hint: 'Magazine style' },
  { key: 'minimalist', label: 'Minimalist', hint: 'Clean and white' },
  { key: 'modern', label: 'Modern', hint: 'Shapes and gradients' },
  { key: 'luxury', label: 'Luxury', hint: 'Dark with gold' },
  { key: 'bold', label: 'Bold', hint: 'Large poster type' },
] as const
export type ShareTemplate = (typeof SHARE_TEMPLATES)[number]['key']

/** `photo` makes a card for that work; `feature` a profile card showing that photo. */
export type ShareChoice = { slug: string; template: ShareTemplate; photo?: string; feature?: string }

function query({ photo, feature, template }: ShareChoice) {
  const params = new URLSearchParams()
  if (photo) params.set('photo', photo)
  if (feature) params.set('feature', feature)
  params.set('template', template)
  return params
}

/** The link to share: its preview on Facebook and Messenger shows the chosen card; `ref` counts visits it brings. */
export const shareCardLink = (choice: ShareChoice) => `${window.location.origin}/share/suppliers/${encodeURIComponent(choice.slug)}?${query(choice)}&ref=share-profile`

/** The card picture itself. JPEG for the preview and share sheet (small), PNG for the download. */
export async function fetchShareCard(choice: ShareChoice, format: 'jpg' | 'png'): Promise<Blob> {
  const params = query(choice)
  params.set('format', format)
  const response = await fetch(`/share/suppliers/${encodeURIComponent(choice.slug)}/card?${params}`).catch(() => null)
  if (!response?.ok) {
    throw new ApiError({
      status: response?.status ?? null,
      code: 'SHARE_CARD',
      message: !response
        ? 'Cannot reach the foreventsPh server. Check your connection and try again.'
        : response.status === 429 ? 'Too many cards at once. Wait a minute, then try again.' : 'The card could not be made. Try again.',
    })
  }
  return response.blob()
}

/** Whether this browser can share a picture to an app such as Messenger. */
export const canShareFiles = () => !!navigator.canShare?.({ files: [new File([''], 'picture.jpg', { type: 'image/jpeg' })] })

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Later, so the browser has started reading it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
