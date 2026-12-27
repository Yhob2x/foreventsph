import { HttpError } from '@/lib/http'
import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const ratioSchema = z.enum(['square', 'portrait', 'landscape', 'story'])
const formatSchema = z.enum(['png', 'jpg'])
const copySchema = z.object({
  headline: z.string().optional(), subline: z.string().optional(), body: z.string().optional(), price: z.string().optional(),
  details: z.array(z.string()).optional(), cta: z.string().optional(),
})
const usageSchema = z.object({ view: z.number(), select: z.number(), create: z.number(), export: z.number(), upgrade: z.number(), businesses: z.number() })
const templateSchema = z.object({
  id: z.string(), name: z.string(), description: z.string(), tier: z.enum(['free', 'premium']), purpose: z.string(), composition: z.string(),
  collection: z.string().nullable(), categories: z.array(z.string()),
  look: z.object({ paper: z.string(), ink: z.string(), muted: z.string(), accent: z.string(), soft: z.string(), font: z.string() }),
  copy: copySchema, ratios: z.array(ratioSchema), formats: z.array(formatSchema),
  available_from: z.string().nullable(), available_until: z.string().nullable(), repeats_yearly: z.boolean(), sort_order: z.number(),
  status: z.enum(['draft', 'published']), live: z.boolean(), preview_url: z.string(), has_custom_preview: z.boolean(), has_artwork: z.boolean(),
  designs_count: z.number(), usage: usageSchema.optional(),
})
const collectionSchema = z.object({
  id: z.string(), slug: z.string(), name: z.string(), description: z.string().nullable(), is_active: z.boolean(), sort_order: z.number(), templates_count: z.number(),
})
const labelled = z.object({ key: z.string(), label: z.string() })
const optionsSchema = z.object({
  compositions: z.array(labelled.extend({ fields: z.array(copySchema.keyof()), photos: z.number() })),
  purposes: z.array(labelled),
  ratios: z.array(z.object({ key: ratioSchema, width: z.number(), height: z.number() })),
  formats: z.array(formatSchema),
  fonts: z.array(labelled),
  colors: z.array(z.enum(['paper', 'ink', 'muted', 'accent', 'soft'])),
  limits: z.object({ headline: z.number(), subline: z.number(), body: z.number(), price: z.number(), cta: z.number(), details: z.number(), detail_length: z.number() }),
  categories: z.array(z.object({ slug: z.string(), name: z.string() })),
  collections: z.array(collectionSchema),
})

export type AdminPromoTemplate = z.infer<typeof templateSchema>
export type AdminPromoCollection = z.infer<typeof collectionSchema>
export type PromoOptions = z.infer<typeof optionsSchema>
export type PromoUsage = z.infer<typeof usageSchema>
export type PromoRatio = z.infer<typeof ratioSchema>
export type PromoSettings = Pick<AdminPromoTemplate,
  'name' | 'description' | 'tier' | 'purpose' | 'composition' | 'collection' | 'categories' | 'look' | 'copy' | 'ratios' | 'formats' | 'available_from' | 'available_until' | 'repeats_yearly' | 'sort_order'>
export type PromoPreview = Pick<PromoSettings, 'composition' | 'look' | 'copy'> & { ratio: PromoRatio; template: string | null }
export type PromoFile = 'preview-image' | 'artwork'
export type CollectionInput = Pick<AdminPromoCollection, 'name' | 'description' | 'is_active' | 'sort_order'>
export type UsagePeriod = '30' | '90' | 'all'

export const adminPromoKey = ['admin', 'promo'] as const

const base = '/admin/promo'
const templateUrl = (id: string) => `${base}/templates/${encodeURIComponent(id)}`

async function call<T>(request: Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return z.object({ data: schema }).parse((await request).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const getPromoOptions = () => call(api.get(`${base}/options`), optionsSchema)
export const listPromoTemplates = (days: UsagePeriod) => call(api.get(`${base}/templates`, { params: { days } }), z.array(templateSchema))
/** Without an id: a new draft. */
export const savePromoTemplate = (id: string | null, input: PromoSettings) =>
  call(id ? api.patch(templateUrl(id), input) : api.post(`${base}/templates`, input), templateSchema)
export const promoTemplateAction = (id: string, action: 'publish' | 'unpublish' | 'duplicate') => call(api.post(`${templateUrl(id)}/${action}`), templateSchema)

export function uploadPromoFile(id: string, file: PromoFile, image: File) {
  const body = new FormData()
  body.append('image', image)
  return call(api.post(`${templateUrl(id)}/${file}`, body, { timeout: 60_000 }), templateSchema)
}
export const removePromoFile = (id: string, file: PromoFile) => call(api.delete(`${templateUrl(id)}/${file}`), templateSchema)

async function picture(request: Promise<{ data: Blob }>): Promise<Blob> {
  try {
    return (await request).data
  } catch (error) {
    // The error envelope arrives as a Blob too, because a picture was asked for.
    if (error instanceof HttpError && error.response?.data instanceof Blob) {
      error.response.data = await error.response.data.text().then(JSON.parse).catch(() => undefined)
    }
    throw toApiError(error)
  }
}
/** Draws settings that are not saved, with placeholder content. */
export const drawPromoPreview = (input: PromoPreview, signal?: AbortSignal) =>
  picture(api.post(`${base}/preview`, input, { responseType: 'blob', timeout: 60_000, signal }))
export const getPromoArtwork = (id: string) => picture(api.get(`${templateUrl(id)}/artwork`, { responseType: 'blob' }))

export const saveCollection = (id: string | null, input: CollectionInput) =>
  call(id ? api.patch(`${base}/collections/${encodeURIComponent(id)}`, input) : api.post(`${base}/collections`, input), collectionSchema)
export async function deleteCollection(id: string) {
  try { await api.delete(`${base}/collections/${encodeURIComponent(id)}`) } catch (error) { throw toApiError(error) }
}

/** First message for a field or anything inside it, from a 422 answer. */
export function fieldError(error: unknown, field: string): string | undefined {
  const apiError = error ? toApiError(error) : null
  if (apiError?.status !== 422 || !apiError.details || typeof apiError.details !== 'object') return undefined
  const found = Object.entries(apiError.details as Record<string, unknown>).find(([key]) => key === field || key.startsWith(`${field}.`))?.[1]
  return Array.isArray(found) && typeof found[0] === 'string' ? found[0] : undefined
}
