import { describe, expect, it, vi } from 'vitest'
import { imagesNotAdded, isHeicFile, prepareImage } from '@/lib/supplier/prepare-image'

const heicTo = vi.fn(async () => new Blob(['jpeg-bytes'], { type: 'image/jpeg' }))
vi.mock('heic-to/csp', () => ({ heicTo }))

describe('prepareImage', () => {
  it('detects HEIC by type or by extension (Windows reports an empty type)', () => {
    expect(isHeicFile(new File([''], 'a.jpg', { type: 'image/heic' }))).toBe(true)
    expect(isHeicFile(new File([''], 'IMG_0001.HEIC', { type: '' }))).toBe(true)
    expect(isHeicFile(new File([''], 'photo.heif'))).toBe(true)
    expect(isHeicFile(new File([''], 'photo.jpg', { type: 'image/jpeg' }))).toBe(false)
  })

  it('passes JPEG/PNG/WebP through untouched', async () => {
    const file = new File(['x'], 'photo.png', { type: 'image/png' })
    expect(await prepareImage(file)).toBe(file)
    expect(heicTo).not.toHaveBeenCalled()
  })

  it('converts HEIC to a JPEG file', async () => {
    const result = await prepareImage(new File(['heic'], 'IMG_0001.HEIC', { type: '' }))
    expect(heicTo).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/jpeg', quality: 0.9 }))
    expect(result.name).toBe('IMG_0001.jpg')
    expect(result.type).toBe('image/jpeg')
  })

  it('tells a photo that is too large apart from a file that is no photo', () => {
    const large = new File(['x'], 'big.jpg', { type: 'image/jpeg' })
    Object.defineProperty(large, 'size', { value: 51 * 1024 * 1024 })
    expect(imagesNotAdded([large])).toBe('Too large: big.jpg. Each photo can be up to 50 MB.')
    expect(imagesNotAdded([new File(['x'], 'notes.txt', { type: 'text/plain' })])).toBe('Not added: notes.txt. Choose JPEG, PNG, WebP or HEIC images.')
  })

  it('says what to do when the photo cannot be read', async () => {
    heicTo.mockRejectedValueOnce(new Error('ERR_LIBHEIF format not supported'))
    await expect(prepareImage(new File(['broken'], 'IMG_0002.HEIC'))).rejects.toThrow('Save it as JPEG')
  })
})
