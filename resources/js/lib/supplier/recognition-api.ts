import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const badgeSchema = z.object({ key: z.string(), label: z.string(), description: z.string() })
const recognitionSchema = z.object({
  level: z.object({ number: z.number().int(), name: z.string() }),
  next: z.object({
    number: z.number().int(), name: z.string(), met: z.number().int(), total: z.number().int(),
    requirements: z.array(z.object({ key: z.string(), label: z.string(), met: z.boolean(), action: z.string().nullable() })),
  }).nullable(),
  levels: z.array(z.string()),
  badges: z.array(badgeSchema),
  /** Badges not earned yet; the description is how to earn one. */
  to_earn: z.array(badgeSchema),
})

export type Recognition = z.infer<typeof recognitionSchema>
export type Badge = z.infer<typeof badgeSchema>

export const recognitionKey = (id: string) => ['supplier', 'businesses', id, 'recognition'] as const

/** Level and badges for one business (recognition audit R-1); members only. */
export async function getRecognition(id: string): Promise<Recognition> {
  try {
    const response = await api.get(`/supplier/businesses/${encodeURIComponent(id)}/recognition`)
    return z.object({ data: recognitionSchema }).parse(response.data).data
  } catch (error) {
    throw toApiError(error)
  }
}
