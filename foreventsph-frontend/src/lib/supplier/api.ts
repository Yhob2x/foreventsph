import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const businessSchema = z.object({
  id: z.string().length(26),
  slug: z.string(),
  name: z.string(),
  tagline: z.string().nullable(),
  description: z.string().nullable(),
  base_location: z.object({ slug: z.string(), name: z.string() }).nullable(),
  address_line: z.string().nullable(),
  show_address: z.boolean(),
  public_email: z.string().nullable(),
  public_phone: z.string().nullable(),
  facebook_url: z.string().nullable(),
  instagram_url: z.string().nullable(),
  tiktok_url: z.string().nullable(),
  website_url: z.string().nullable(),
  years_in_business: z.number().int().nullable(),
  status: z.string(),
  verification_status: z.string(),
  role: z.string().nullable(),
  categories: z.array(z.object({ slug: z.string(), name: z.string(), is_primary: z.boolean(), is_active: z.boolean() })),
  service_areas: z.array(
    z.object({ slug: z.string(), name: z.string(), type: z.string(), province: z.string().nullable(), is_active: z.boolean() }),
  ),
  event_types: z.array(z.object({ slug: z.string(), name: z.string() })),
  completeness: z.object({
    score: z.number().int(),
    missing: z.array(z.object({ key: z.string(), label: z.string() })),
  }),
  updated_at: z.string().nullable(),
})

const entitlementsSchema = z.object({
  plan: z.object({ code: z.string(), name: z.string() }),
  limits: z.object({
    service_areas: z.object({ max: z.number().int().nullable(), used: z.number().int() }),
    portfolio_photos: z.object({ max: z.number().int().nullable(), used: z.number().int() }),
  }),
  features: z.object({
    analytics_level: z.string(),
    featured_eligible: z.boolean(),
    inquiries_direct: z.boolean(),
    leads_matching: z.boolean(),
  }),
})

export type Business = z.infer<typeof businessSchema>
export type Entitlements = z.infer<typeof entitlementsSchema>

export type ProfileInput = Partial<{
  name: string
  slug: string
  tagline: string | null
  description: string | null
  base_location: string | null
  address_line: string | null
  show_address: boolean
  public_email: string | null
  public_phone: string | null
  facebook_url: string | null
  instagram_url: string | null
  tiktok_url: string | null
  website_url: string | null
  years_in_business: number | null
}>

export type SelectionKind = 'categories' | 'service-areas' | 'event-types'

export const businessKey = (id: string) => ['supplier', 'business', id] as const
export const entitlementsKey = (id: string) => ['supplier', 'business', id, 'entitlements'] as const

const base = (id: string) => `/supplier/businesses/${encodeURIComponent(id)}`

async function call<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return z.object({ data: schema }).parse((await run()).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const getBusiness = (id: string) => call(() => api.get(base(id)), businessSchema)

export const updateBusiness = (id: string, input: ProfileInput) => call(() => api.patch(base(id), input), businessSchema)

/** Replaces a whole selection; for categories the first slug becomes the primary category. */
export function replaceSelection(id: string, kind: SelectionKind, slugs: string[]) {
  const field = kind.replace('-', '_')
  return call(() => api.put(`${base(id)}/${kind}`, { [field]: slugs }), businessSchema)
}

export const getEntitlements = (id: string) => call(() => api.get(`${base(id)}/entitlements`), entitlementsSchema)
