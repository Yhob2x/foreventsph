import { z } from 'zod'
import { api, ApiError, toApiError } from '@/lib/api'

/** Mirrors App\Services\Moderation\ModerationActionService::present (BR-316, BR-317). */
export const decisionSchema = z.object({
  id: z.string(),
  type: z.string(),
  about: z.string().nullable(),
  photo_id: z.string().nullable().default(null),
  reason: z.string(),
  decided_at: z.string().nullable(),
  can_ask_review: z.boolean(),
  review: z.object({ message: z.string(), sent_at: z.string(), answer: z.string().nullable(), answered_at: z.string().nullable() }).nullable(),
})
export type Decision = z.infer<typeof decisionSchema>

const TITLE: Record<string, string> = {
  business_rejected: 'Changes needed before publication',
  business_unpublished: 'Your business is offline',
  business_suspended: 'Your business is suspended',
  photo_removed: 'Photo or video removed',
  offering_removed: 'Package or service taken offline',
  image_removed: 'Image removed',
  badge_removed: 'Badge removed',
  rankings_excluded: 'Left out of public rankings',
  account_suspended: 'Your account is suspended',
}
export const decisionTitle = ({ type, about }: { type: string; about: string | null }) => `${TITLE[type] ?? 'Decision by foreventsPh'}${about ? `: ${about}` : ''}`

const suspensionSchema = z.object({ decision: decisionSchema, review_url: z.string().startsWith('/api/v1/account-reviews/') })

/** The decision a refused sign-in explains, when the server sent it. */
export function suspensionOf(error: ApiError | null) {
  return error?.code === 'ACCOUNT_SUSPENDED' ? suspensionSchema.safeParse(error.details).data ?? null : null
}

/** Uses the signed link of the sign-in attempt, because a suspended person has no session. */
export async function askAccountReview(url: string, message: string): Promise<Decision> {
  try {
    return z.object({ data: decisionSchema }).parse((await api.post(url, { message }, { baseURL: '' })).data).data
  } catch (error) {
    const failure = toApiError(error)
    // The link works for one hour.
    throw failure.status === 403 ? new ApiError({ ...failure, message: 'This took too long. Sign in again, then send your request.', status: 403 }) : failure
  }
}
