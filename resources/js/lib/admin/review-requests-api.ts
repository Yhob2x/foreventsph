import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\ReviewRequestController (O-05, BR-317). */
const requestSchema = z.object({
  id: z.string(),
  type: z.string(),
  about: z.string().nullable(),
  photo_id: z.string().nullable(),
  reason: z.string(),
  decided_at: z.string().nullable(),
  decided_by: z.string().nullable(),
  message: z.string(),
  sent_at: z.string().nullable(),
  supplier: z.object({ id: z.string(), name: z.string() }).nullable(),
  user: z.object({ id: z.string(), name: z.string() }).nullable(),
})
const pageSchema = z.object({
  data: z.array(requestSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})

export type ReviewRequest = z.infer<typeof requestSchema>
export const reviewRequestsKey = ['admin', 'review-requests'] as const

export async function listReviewRequests(page = 1) {
  try {
    return pageSchema.parse((await api.get('/admin/review-requests', { params: { page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function refuseReviewRequest(id: string, answer: string): Promise<void> {
  try {
    await api.post(`/admin/review-requests/${encodeURIComponent(id)}/refuse`, { answer })
  } catch (error) {
    throw toApiError(error)
  }
}
