import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { milestoneKinds } from '@/lib/event-plans'

const listsSchema = z.object({
  tasks: z.array(z.object({ group: z.string(), title: z.string(), days_before: z.number().int(), supplier_category: z.string().nullable() })),
  milestones: z.array(z.object({ kind: z.enum(milestoneKinds), title: z.string(), days_before: z.number().int() })),
  budget: z.array(z.object({ name: z.string(), supplier_category: z.string().nullable() })),
})
const starterSchema = listsSchema.extend({
  event_type: z.object({ slug: z.string(), name: z.string() }),
  is_default: z.boolean(),
  updated_by: z.string().nullable(),
  updated_at: z.string().nullable(),
})

export type StarterLists = z.infer<typeof listsSchema>
export type Starter = z.infer<typeof starterSchema>

export const starterKey = (slug: string) => ['admin', 'event-plan-starter', slug] as const

async function request(method: 'get' | 'put' | 'delete', slug: string, data?: StarterLists): Promise<Starter> {
  try {
    const answer = await api.request({ method, url: `/admin/event-types/${encodeURIComponent(slug)}/starter`, data })
    return z.object({ data: starterSchema }).parse(answer.data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const getStarter = (slug: string) => request('get', slug)
export const saveStarter = (slug: string, lists: StarterLists) => request('put', slug, lists)
export const resetStarter = (slug: string) => request('delete', slug)
