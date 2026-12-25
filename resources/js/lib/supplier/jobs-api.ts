import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Supplier\OpenJobController (WP-8.1). Never customer data, notes or the exact budget. */
const named = z.object({ slug: z.string(), name: z.string() })
const pageSchema = z.object({
  data: z.array(z.object({
    request: z.string(),
    category: named,
    event_type: z.string().nullable(),
    event_date: z.string(),
    location: z.string().nullable(),
    guest_count: z.number(),
    budget_band: z.string().nullable(),
    places: z.number(),
    places_left: z.number(),
    posted_at: z.string(),
  })),
  meta: z.object({
    current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number(),
    /** Why this business cannot apply; null when it can. */
    blocked: z.enum(['suspended', 'not_published', 'not_verified', 'monthly_limit']).nullable(),
    categories: z.array(named),
    locations: z.array(named),
  }),
})

export type OpenJobPage = z.infer<typeof pageSchema>
export type OpenJob = OpenJobPage['data'][number]
export type OpenJobFilters = { category?: string; location?: string; page?: number }

export const jobsKey = (businessId: string) => ['supplier', businessId, 'jobs'] as const
const url = (businessId: string) => `/supplier/businesses/${encodeURIComponent(businessId)}/jobs`

export async function listJobs(businessId: string, filters: OpenJobFilters): Promise<OpenJobPage> {
  try {
    return pageSchema.parse((await api.get(url(businessId), { params: filters })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Opens a lead for this job and returns its id; the customer hears nothing until the proposal is sent. */
export async function applyToJob(businessId: string, job: Pick<OpenJob, 'request' | 'category'>): Promise<string> {
  try {
    const response = await api.post(`${url(businessId)}/${encodeURIComponent(job.request)}/apply`, { category: job.category.slug })
    return z.object({ data: z.object({ id: z.string() }) }).parse(response.data).data.id
  } catch (error) {
    throw toApiError(error)
  }
}
