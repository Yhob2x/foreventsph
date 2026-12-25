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

const isImage = (file: File) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || isHeicFile(file)
/** Checked before an upload starts; the server checks again. */
export const canUploadImage = (file: File) => isImage(file) && file.size <= MAX_BYTES
/** Which files were left out and why: the wrong kind, or too large. */
export function imagesNotAdded(files: File[]) {
  const names = (list: File[]) => list.map((file) => file.name).join(', ')
  const large = files.filter(isImage)
  const other = files.filter((file) => !isImage(file))
  return [
    other.length > 0 && `Not added: ${names(other)}. Choose JPEG, PNG, WebP or HEIC images.`,
    large.length > 0 && `Too large: ${names(large)}. Each photo can be up to 50 MB.`,
  ].filter(Boolean).join(' ')
}

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
