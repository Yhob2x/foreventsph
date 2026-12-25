import { z } from 'zod'

/** Mirrors threadSummary of App\Models\SupplierInquiry (WP-2.6) and LeadDistribution (WP-8.3); null when there is nobody to write to. */
export const threadSummarySchema = z.object({ total: z.number(), unread: z.number(), can_send: z.boolean() }).nullable()
export type ThreadSummary = z.infer<typeof threadSummarySchema>
