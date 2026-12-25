import { ApiError } from '@/lib/api'

const HEIC_NAME = /\.(heic|heif)$/i

/** Windows browsers often report HEIC files with an empty type, so the extension counts too. */
export function isHeicFile(file: File): boolean {
  return /^image\/hei[cf]/.test(file.type) || HEIC_NAME.test(file.name)
}

/**
 * The API accepts JPEG/PNG/WebP only, so HEIC/HEIF photos (iPhone) are converted to JPEG in the
 * browser first. The converter (~2 MB WebAssembly) loads only when a HEIC file is chosen.
 */
export async function prepareImage(file: File): Promise<File> {
  if (!isHeicFile(file)) return file
  // The build without eval, which the Content-Security-Policy blocks (SecurityHeaders).
  const { heicTo } = await import('heic-to/csp')
    .catch(() => { throw new ApiError({ status: null, code: 'NETWORK_ERROR', message: 'The converter for HEIC photos could not load. Check your connection and try again.' }) })
  const jpeg = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 })
    .catch(() => { throw new ApiError({ status: null, code: 'IMAGE_NOT_READ', message: 'We could not open this HEIC photo. Save it as JPEG, then choose it again.' }) })
  return new File([jpeg], file.name.replace(HEIC_NAME, '') + '.jpg', { type: 'image/jpeg' })
}

const MAX_BYTES = 50 * 1024 * 1024

/** Checked before an upload starts; the server checks again. */
export const canUploadImage = (file: File) => (['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || isHeicFile(file)) && file.size <= MAX_BYTES
export const imagesNotAdded = (files: File[]) => `Not added: ${files.map((file) => file.name).join(', ')}. Choose JPEG, PNG, WebP or HEIC images of 50 MB or smaller.`

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
