import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

export const healthSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  version: z.string(),
  environment: z.string(),
  time: z.string(),
  checks: z.object({
    database: z.enum(['ok', 'unavailable']),
    storage: z.enum(['ok', 'unavailable']).optional(),
    queue: z.enum(['ok', 'delayed', 'unknown']).optional(),
  }),
})

export type Health = z.infer<typeof healthSchema>

/** GET /api/v1/health — 503 still carries a valid body ("degraded"), so both are accepted. */
export async function fetchHealth(): Promise<Health> {
  try {
    const response = await api.get('/health', {
      validateStatus: (status) => status === 200 || status === 503,
    })
    return healthSchema.parse(response.data)
  } catch (error) {
    throw toApiError(error)
  }
}
