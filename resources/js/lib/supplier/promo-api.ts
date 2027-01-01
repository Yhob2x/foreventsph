import { HttpError } from '@/lib/http'
import { z } from 'zod'
import { api, ApiError, toApiError } from '@/lib/api'

/** Promo Studio (WP-2.15). The server draws every picture and checks the plan; this only asks for it. */
const named = z.object({ slug: z.string(), name: z.string() })
const ratioKey = z.enum(['square', 'portrait', 'landscape', 'story'])
const formatKey = z.enum(['png', 'jpg'])
const text = z.string().nullable().default(null)
const contentSchema = z.object({
  headline: text, subline: text, body: text, price: text, cta: text,
  details: z.array(z.string()).default([]),
  photos: z.array(z.string()).default([]),
  palette: text, accent: text,
  mirrored: z.boolean().default(false), mono: z.boolean().default(false),
  show_logo: z.boolean().default(true), show_contact: z.boolean().default(true), show_qr: z.boolean().default(true),
})
const offerSchema = z.object({
  type: z.enum(['package', 'service']), id: z.string(), name: z.string(),
  content: contentSchema.pick({ headline: true, subline: true, body: true, price: true, details: true }),
})
export const studioSchema = z.object({
  access: z.object({
    premium: z.boolean(), plan: z.object({ code: z.string(), name: z.string() }),
    ended_at: z.string().nullable(), checkout_url: z.string().nullable(),
    /** Premium is open because of a rank held now, not through the plan. */
    unlocked_by_ranking: z.boolean().default(false),
  }),
  categories: z.array(named),
  photos: z.array(z.object({ id: z.string(), url: z.string(), srcset: z.string().nullish(), alt: z.string().nullable() })),
  offers: z.array(offerSchema),
  /** Colour variations for every template: paper, ink and highlight. */
  palettes: z.array(z.object({ key: z.string(), name: z.string(), colors: z.array(z.string()).length(3) })).default([]),
  profile: z.object({ name: z.string().default(''), town: text, public: z.boolean(), has_logo: z.boolean(), contacts: z.array(z.string()) }),
  limits: z.object({
    headline: z.number(), subline: z.number(), body: z.number(), price: z.number(), cta: z.number(),
    details: z.number(), detail_length: z.number(),
  }),
})
export const templateSchema = z.object({
  id: z.string(), name: z.string(), description: z.string().nullable(), tier: z.enum(['free', 'premium']),
  purpose: z.object({ key: z.string(), name: z.string() }),
  collection: named.nullable(),
  /** Empty: suits every category. */
  categories: z.array(named),
  ratios: z.array(z.object({ key: ratioKey, width: z.number(), height: z.number() })).min(1),
  formats: z.array(formatKey).min(1),
  editable: z.object({ fields: z.array(z.enum(['headline', 'subline', 'body', 'price', 'details', 'cta'])), photos: z.number(), mirrors: z.boolean().default(false) }),
  preview_url: z.string(),
})
const templateDetailSchema = templateSchema.extend({ allowed: z.boolean(), defaults: contentSchema })
export const designSchema = z.object({
  id: z.string(), name: z.string(), ratio: ratioKey, content: contentSchema, template: templateSchema,
  locked: z.boolean(), updated_at: z.string().nullable(),
})

export type PromoStudio = z.infer<typeof studioSchema>
export type PromoContent = z.infer<typeof contentSchema>
export type PromoTemplate = z.infer<typeof templateSchema>
export type PromoTemplateDetail = z.infer<typeof templateDetailSchema>
export type PromoDesign = z.infer<typeof designSchema>
export type PromoRatio = PromoTemplate['ratios'][number]
export type PromoRatioKey = PromoRatio['key']
export type PromoFormat = z.infer<typeof formatKey>
type DesignInput = { name: string; ratio: PromoRatioKey; content: PromoContent }

/** Where the studio is, kept in the URL. An empty place is the template library. */
export type StudioPlace = Partial<Record<'template' | 'new' | 'shape' | 'design' | 'view' | 'q', string>>
export type GoTo = (place: StudioPlace, options?: { replace?: boolean }) => void

export const RATIO_LABEL: Record<PromoRatioKey, string> = { square: 'Square', portrait: 'Portrait', landscape: 'Landscape', story: 'Story' }
export const ratioOf = (template: PromoTemplate, key?: string | null) => template.ratios.find((ratio) => ratio.key === key) ?? template.ratios[0]
export { formatDate } from '@/lib/admin/format'

/** Without spaces around texts and empty lines, so content that draws the same picture is also equal. */
export function cleanContent(content: PromoContent): PromoContent {
  const trim = (value: string | null) => value?.trim() || null
  return {
    ...content,
    headline: trim(content.headline), subline: trim(content.subline), body: trim(content.body), price: trim(content.price), cta: trim(content.cta),
    details: content.details.map((line) => line.trim()).filter(Boolean),
  }
}

type CaptionSource = {
  headline: string | null; subline: string | null; price: string | null
  name: string; category: string | null; town: string | null
  /** The public profile link, or null while the profile is not public. */
  url: string | null
}

/** "Kabankalan City" → "Kabankalan", "Hair & Makeup" → "HairMakeup". */
const tagWord = (text: string) => text.replace(/\bcity\b/gi, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  .map((word) => word[0].toUpperCase() + word.slice(1)).join('')

/**
 * A Facebook caption from the design's own texts and the real profile: no AI and no claims the supplier did not write.
 * Hashtags come from the town and main category only (the market is Negros).
 */
export function buildCaption({ headline, subline, price, name, category, town, url }: CaptionSource): string {
  const place = town ? tagWord(town) : ''
  const trade = category ? tagWord(category) : ''
  const tags = [...new Set([place && `#${place}Events`, trade && `#${place || 'Negros'}${trade}`, '#NegrosEvents'].filter(Boolean))]
  const who = [name.trim(), [category, town && `in ${town}`].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
  const blocks = [
    [headline, subline, price].map((line) => line?.trim()).filter(Boolean).join('\n'),
    [who, url && `See our work and send us an inquiry on foreventsPh: ${url}`].filter(Boolean).join('\n'),
    tags.join(' '),
  ]
  return blocks.filter(Boolean).join('\n\n')
}

const base = (business: string) => `/supplier/businesses/${encodeURIComponent(business)}/promo`
const templateUrl = (business: string, id: string) => `${base(business)}/templates/${encodeURIComponent(id)}`
const designUrl = (business: string, id: string) => `${base(business)}/designs/${encodeURIComponent(id)}`
const DRAWING = { responseType: 'blob', timeout: 60_000 } as const

async function call<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try { return z.object({ data: schema }).parse((await run()).data).data }
  catch (error) { throw toApiError(error) }
}

/** A picture. Its error body arrives as a Blob too, so it is read back into the normal API error first. */
export async function picture(run: () => Promise<{ data: Blob }>): Promise<Blob> {
  try {
    return (await run()).data
  } catch (error) {
    if (error instanceof HttpError && error.response) {
      if (error.response.status === 429) {
        throw new ApiError({ status: 429, code: 'TOO_MANY_PICTURES', message: 'That is a lot of pictures in one minute. Wait a moment, then try again.' })
      }
      if (error.response.data instanceof Blob) {
        try { error.response.data = JSON.parse(await error.response.data.text()) } catch { error.response.data = undefined }
      }
    }
    throw toApiError(error)
  }
}

export const promoKeys = {
  studio: (business: string) => ['supplier', 'business', business, 'promo', 'studio'] as const,
  templates: (business: string) => ['supplier', 'business', business, 'promo', 'templates'] as const,
  template: (business: string, id: string) => ['supplier', 'business', business, 'promo', 'template', id] as const,
  preview: (business: string, id: string, ratio: string, content: PromoContent) => ['supplier', 'business', business, 'promo', 'preview', id, ratio, content] as const,
  designs: (business: string) => ['supplier', 'business', business, 'promo', 'designs'] as const,
  design: (business: string, id: string) => ['supplier', 'business', business, 'promo', 'design', id] as const,
}

export const getStudio = (business: string) => call(() => api.get(base(business)), studioSchema)
export const getTemplates = (business: string) => call(() => api.get(`${base(business)}/templates`), z.array(templateSchema))
export const getTemplate = (business: string, id: string) => call(() => api.get(templateUrl(business, id)), templateDetailSchema)
export const previewTemplate = (business: string, id: string, input: { ratio: PromoRatioKey; content: PromoContent }) =>
  picture(() => api.post(`${templateUrl(business, id)}/preview`, input, DRAWING))
export async function recordPromoEvent(business: string, id: string, type: 'view' | 'select' | 'upgrade') {
  try { await api.post(`${templateUrl(business, id)}/events`, { type }) } catch (error) { throw toApiError(error) }
}

export const getDesigns = (business: string) => call(() => api.get(`${base(business)}/designs`), z.array(designSchema))
export const getDesign = (business: string, id: string) => call(() => api.get(designUrl(business, id)), designSchema)
export const createDesign = (business: string, input: DesignInput & { template: string }) => call(() => api.post(`${base(business)}/designs`, input), designSchema)
export const updateDesign = (business: string, id: string, input: DesignInput) => call(() => api.patch(designUrl(business, id), input), designSchema)
export async function deleteDesign(business: string, id: string) {
  try { await api.delete(designUrl(business, id)) } catch (error) { throw toApiError(error) }
}
export const exportDesign = (business: string, id: string, format: PromoFormat) =>
  picture(() => api.post(`${designUrl(business, id)}/export`, { format }, DRAWING))
/** Address for an <img>; it changes with every save. */
export const designPreviewUrl = (business: string, design: PromoDesign) =>
  `/api/v1${designUrl(business, design.id)}/preview?v=${encodeURIComponent(design.updated_at ?? '')}`
