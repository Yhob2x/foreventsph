import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Enums\ContentReportReason (WP-2.11). */
export const REPORT_REASONS = [
  { value: 'copyright', label: 'Uses someone else’s photo or work without permission' },
  { value: 'impersonation', label: 'Pretends to be another business or person' },
  { value: 'inappropriate', label: 'Inappropriate or offensive' },
  { value: 'spam', label: 'Spam or misleading' },
  { value: 'fraud', label: 'Scam or fraud' },
  { value: 'other', label: 'Something else' },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]['value']
export type ReportTarget = { type: 'portfolio_item' | 'inquiry_message'; id: string } | { type: 'supplier' | 'event_plan'; slug: string }
export type ReportInput = { target: ReportTarget; reason: ReportReason; details?: string; reporter_email?: string }

/** POST /reports. The server answers 202 also for a repeat report; it never says whether one existed. */
export async function submitReport({ target, ...rest }: ReportInput): Promise<string> {
  try {
    const response = await api.post('/reports', { target_type: target.type, target: 'slug' in target ? target.slug : target.id, ...rest })
    return z.object({ data: z.object({ message: z.string() }) }).parse(response.data).data.message
  } catch (error) {
    throw toApiError(error)
  }
}
