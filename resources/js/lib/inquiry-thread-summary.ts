import { z } from 'zod'

/** Mirrors App\Models\SupplierInquiry::threadSummary (WP-2.6); null for an inquiry sent without an account. */
export const threadSummarySchema = z.object({ total: z.number(), unread: z.number(), can_send: z.boolean() }).nullable()
export type ThreadSummary = z.infer<typeof threadSummarySchema>
