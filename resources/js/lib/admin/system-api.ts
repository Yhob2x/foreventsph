import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\SystemStatusController (WP-9.20). */
const statusSchema = z.object({
  queue: z.enum(['ok', 'delayed', 'unknown']),
  scheduler: z.enum(['ok', 'late', 'never']),
  failed_jobs: z.number().int(),
  failed_tasks: z.array(z.string()),
  refunds_asked: z.number().int().nullable(),
  ranking_spikes: z.number().int(),
  publication: z.object({ automatic: z.boolean(), published_by_system_7_days: z.number().int() }),
})
export type SystemStatus = z.infer<typeof statusSchema>
export const systemStatusKey = ['admin', 'system-status'] as const

async function call(request: () => Promise<{ data: unknown }>) {
  try {
    return z.object({ data: statusSchema }).parse((await request()).data).data
  } catch (error) {
    throw toApiError(error)
  }
}
export const getSystemStatus = () => call(() => api.get('/admin/system-status'))
export const retryFailedJobs = () => call(() => api.post('/admin/system-status/retry-jobs'))
export const setAutomaticPublication = (automatic: boolean) => call(() => api.put('/admin/publication-settings', { automatic }))

/** What no queue shows but needs a person. Empty when everything runs. */
export function attentionItems(status: SystemStatus) {
  const items: { key: string; title: string; text: string; to?: string; retry?: boolean }[] = []
  if (status.refunds_asked) items.push({ key: 'refunds', title: `${status.refunds_asked} ${status.refunds_asked === 1 ? 'refund' : 'refunds'} asked`, text: 'Featured weeks that did not start. Pay the money back, then record it.', to: '/admin/payments?status=refund_asked' })
  if (status.ranking_spikes) items.push({ key: 'spikes', title: `${status.ranking_spikes} unusual ranking ${status.ranking_spikes === 1 ? 'jump' : 'jumps'} this week`, text: 'Check whether the appreciations look real.', to: '/admin/rankings' })
  if (status.queue === 'delayed') items.push({ key: 'queue', title: 'Background work is delayed', text: 'Photos stay on "Processing" and emails wait. The queue worker on the server probably stopped.' })
  if (status.scheduler !== 'ok') items.push({ key: 'scheduler', title: status.scheduler === 'never' ? 'Scheduled tasks have not run yet' : 'Scheduled tasks stopped', text: 'Reminders, plan ends and clean-ups do not happen. The scheduler on the server must run every minute.' })
  if (status.failed_tasks.length) items.push({ key: 'tasks', title: `${status.failed_tasks.length} scheduled ${status.failed_tasks.length === 1 ? 'task' : 'tasks'} failed`, text: `${status.failed_tasks.join(', ')}. Each runs again by itself; this disappears when it works.` })
  if (status.failed_jobs) items.push({ key: 'jobs', title: `${status.failed_jobs} background ${status.failed_jobs === 1 ? 'job' : 'jobs'} failed`, text: 'For example a photo or an email. The reason is in the server log.', retry: true })
  return items
}
