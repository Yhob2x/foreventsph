import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Event collaborators (WP-2.17). Mirrors AlbumCollaboratorController and CollaborationController. */
const creditSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'accepted', 'declined', 'removed']),
  role: z.string().nullable(),
  supplier: z.object({ id: z.string(), name: z.string(), slug: z.string(), logo_url: z.string().nullable() }),
})
export type AlbumCredit = z.infer<typeof creditSchema>

const candidateSchema = z.object({
  id: z.string(), name: z.string(), logo_url: z.string().nullable(),
  category: z.object({ slug: z.string(), name: z.string() }).nullable(), location: z.string().nullable(),
})
export type CreditCandidate = z.infer<typeof candidateSchema>

const collaborationSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'accepted']),
  role: z.string().nullable(),
  album: z.object({ title: z.string(), cover_url: z.string().nullable(), url: z.string().nullable().default(null) }),
  owner: z.object({ name: z.string(), slug: z.string(), logo_url: z.string().nullable() }),
})
export type Collaboration = z.infer<typeof collaborationSchema>

const business = (id: string) => `/supplier/businesses/${encodeURIComponent(id)}`
const credits = (id: string, album: string) => `${business(id)}/albums/${encodeURIComponent(album)}/collaborators`
async function call<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try { return z.object({ data: schema }).parse((await run()).data).data }
  catch (error) { throw toApiError(error) }
}

export const creditsKey = (id: string, album: string) => ['supplier', 'business', id, 'albums', album, 'credits'] as const
export const getCredits = (id: string, album: string) => call(() => api.get(credits(id, album)), z.array(creditSchema))
export const inviteCredit = (id: string, album: string, input: { supplier: string; category?: string | null; role?: string | null }) =>
  call(() => api.post(credits(id, album), input), creditSchema)
export async function removeCredit(id: string, album: string, credit: string) {
  try { await api.delete(`${credits(id, album)}/${encodeURIComponent(credit)}`) } catch (error) { throw toApiError(error) }
}
export const searchCandidates = (id: string, q: string, category: string | null) =>
  call(() => api.get(`${business(id)}/collaborator-search`, { params: { q: q || undefined, category: category || undefined } }), z.array(candidateSchema))

export const collaborationsKey = (id: string) => ['supplier', 'business', id, 'collaborations'] as const
export const getCollaborations = (id: string) => call(() => api.get(`${business(id)}/collaborations`), z.array(collaborationSchema))
export const respondCollaboration = (id: string, credit: string, action: 'accept' | 'decline' | 'leave') =>
  call(() => api.post(`${business(id)}/collaborations/${encodeURIComponent(credit)}/${action}`), z.object({ id: z.string(), status: z.string() }))
