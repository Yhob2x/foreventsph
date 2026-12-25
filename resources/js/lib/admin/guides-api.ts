import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const named = z.object({ slug: z.string(), name: z.string() }).nullable()
const guideSchema = z.object({
  slug: z.string(), title: z.string(), summary: z.string(), body: z.string(),
  event_type: named, category: named, location: named,
  published_at: z.string().nullable(), updated_at: z.string(),
})
export type AdminGuide = z.infer<typeof guideSchema>
/** Links are slugs; null means "any". */
export type GuideInput = { title: string; summary: string; body: string; event_type: string | null; category: string | null; location: string | null; published: boolean }
export const adminGuidesKey = ['admin', 'guides'] as const

export async function listGuides(): Promise<AdminGuide[]> {
  try {
    return z.object({ data: z.array(guideSchema) }).parse((await api.get('/admin/guides')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

/** Adds a guide, or changes the one with this address. */
export async function saveGuide(slug: string | null, input: Partial<GuideInput>): Promise<void> {
  try {
    await (slug === null ? api.post('/admin/guides', input) : api.patch(`/admin/guides/${encodeURIComponent(slug)}`, input))
  } catch (error) {
    throw toApiError(error)
  }
}

export async function deleteGuide(slug: string): Promise<void> {
  try {
    await api.delete(`/admin/guides/${encodeURIComponent(slug)}`)
  } catch (error) {
    throw toApiError(error)
  }
}
