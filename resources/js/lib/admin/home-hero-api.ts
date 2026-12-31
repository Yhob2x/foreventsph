import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\HomeHeroController (WP-9.39). */
const heroSchema = z.object({
  slides: z.array(z.object({ key: z.enum(['welcome', 'suppliers', 'planner']), enabled: z.boolean(), title: z.string(), accent: z.string(), text: z.string() })),
  photos: z.array(z.object({ name: z.string(), url: z.string() })),
  max_photos: z.number(),
})
export type HomeHeroSettings = z.infer<typeof heroSchema>
export const homeHeroKey = ['admin', 'home-hero'] as const
const url = '/admin/home-hero'

async function call(request: Promise<{ data: unknown }>): Promise<HomeHeroSettings> {
  try {
    return z.object({ data: heroSchema }).parse((await request).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const getHomeHero = () => call(api.get(url))
export const saveHeroSlides = (slides: HomeHeroSettings['slides']) => call(api.put(url, { slides }))
export const orderHeroPhotos = (photos: string[]) => call(api.put(url, { photos }))
export const removeHeroPhoto = (name: string) => call(api.delete(`${url}/photos/${encodeURIComponent(name)}`))
export function addHeroPhoto(photo: File) {
  const body = new FormData()
  body.append('photo', photo)
  return call(api.post(`${url}/photos`, body, { timeout: 60_000 }))
}
