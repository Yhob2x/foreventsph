import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { businessKey } from '@/lib/supplier/api'
import { albumsKey, portfolioKey, uploadPortfolioImage, type PortfolioItem } from '@/lib/supplier/portfolio-api'
import { canUploadImage, imagesNotAdded, isHeicFile, prepareImage } from '@/lib/supplier/prepare-image'

/** `preview` is a temporary browser link to the chosen file; null when the browser cannot show it (HEIC). */
export type Upload = { file: File; preview: string | null; status: 'waiting' | 'uploading' | 'done' | 'failed'; /** Percent sent to the server. */ progress?: number; error?: string }
/** The server takes 10 uploads a minute. */
const LIMIT_WAIT = 60_000

/** Uploads portfolio photos one after another (the server takes one request per file); used by Manage photos and the Go live form. */
export function usePhotoUploads(businessId: string, { max, used }: { max?: number | null; used: number }) {
  const queryClient = useQueryClient()
  const [uploads, setUploads] = useState<Upload[]>([])
  const [uploading, setUploading] = useState(false)
  /** Waiting for the server's upload limit; `uploading` stays true. */
  const [paused, setPaused] = useState(false)
  const [uploaded, setUploaded] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const left = useRef(false)
  useEffect(() => {
    left.current = false
    return () => { left.current = true }
  }, [])
  // Changes wait for the fresh list. The business too: deleting a removed photo ends the decision about it. Its key covers the plan limits.
  const refresh = async () => {
    await Promise.all([portfolioKey(businessId), businessKey(businessId), albumsKey(businessId)].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
  }

  /** Returns the files it took, so the caller can start them at once. */
  function add(chosen: File[]): Upload[] {
    const refused = chosen.filter((file) => !canUploadImage(file))
    setError(refused.length ? imagesNotAdded(refused) : null)
    const fresh = chosen.filter((file) => !refused.includes(file)).map((file): Upload => ({ file, preview: isHeicFile(file) ? null : URL.createObjectURL(file), status: 'waiting' }))
    setUploaded(0)
    setUploads((all) => [...all.filter((upload) => upload.status !== 'done'), ...fresh])
    return fresh
  }

  /** Returns how many were uploaded. `onItem` runs after each photo and must not throw: the photo is already saved. */
  async function upload(batch: Upload[], { rights, caption = '', altText = '', onItem }: { rights: boolean; caption?: string; altText?: string; onItem?: (item: PortfolioItem) => Promise<void> }): Promise<number> {
    const problems = [
      batch.length === 0 && 'Choose an image to upload.',
      typeof max === 'number' && batch.length > 0 && used + batch.length > max && `Your plan allows ${max} photos. You can add ${Math.max(0, max - used)} more.`,
      !rights && 'Confirm that you own or may use this work and have consent from the people shown to publish it.',
    ].filter(Boolean)
    setError(problems.length > 0 ? problems.join(' ') : null)
    if (problems.length > 0) return 0
    setUploaded(0)
    setUploading(true)
    const change = (file: File, changes: Partial<Upload>) => setUploads((all) => all.map((entry) => (entry.file === file ? { ...entry, ...changes } : entry)))
    let done = 0
    let waited = false
    const rest = [...batch]
    // Who leaves the page gives up the rest: nothing may appear in the portfolio unseen.
    while (rest.length > 0 && !left.current) {
      const { file } = rest[0]
      change(file, { status: 'uploading', progress: 0, error: undefined })
      try {
        const item = await uploadPortfolioImage(businessId, await prepareImage(file), caption.trim(), altText.trim(), rights, (progress) => change(file, { progress }))
        // In the list at once, so the photo never disappears between the upload and the fresh list.
        queryClient.setQueryData<PortfolioItem[]>(portfolioKey(businessId), (items) => items && [...items.filter(({ id }) => id !== item.id), item])
        change(file, { status: 'done' })
        done += 1
        waited = false
        await onItem?.(item)
      } catch (reason) {
        if (toApiError(reason).status === 429) {
          change(file, { status: 'waiting' })
          // Still refused after the wait, for example by uploads in another window: keep the rest ready.
          if (waited) {
            setError('You can upload 10 photos a minute. Wait a minute, then upload the rest.')
            break
          }
          waited = true
          setPaused(true)
          await new Promise((resolve) => setTimeout(resolve, LIMIT_WAIT))
          setPaused(false)
          continue
        }
        change(file, { status: 'failed', error: withFieldMessage(reason).message })
      }
      rest.shift()
    }
    setUploading(false)
    setUploaded(done)
    // They are in the photo list now; a second copy here would only push that list down.
    setUploads((all) => all.every((entry) => entry.status === 'done') ? [] : all)
    void refresh()
    return done
  }

  return {
    uploads, uploading, paused, uploaded, error, setError, refresh, add, upload,
    remove: (entry: Upload) => setUploads((all) => all.filter((other) => other !== entry)),
    // A failed photo stays in the batch, so uploading again retries it.
    waiting: uploads.filter((entry) => entry.status === 'waiting' || entry.status === 'failed'),
  }
}
