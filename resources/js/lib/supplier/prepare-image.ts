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
  const { heicTo } = await import('heic-to')
  const jpeg = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 })
  return new File([jpeg], file.name.replace(HEIC_NAME, '') + '.jpg', { type: 'image/jpeg' })
}

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
