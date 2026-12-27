import { HttpError } from '@/lib/http'
import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\ContentStudioController, GeneratedContentController and ContentTemplateController (WP-9.19). */
export const CONTENT_STATUSES = ['generated', 'draft', 'in_review', 'approved', 'scheduled', 'published', 'archived'] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]
export const CONTENT_STATUS_LABEL: Record<ContentStatus, string> = {
  generated: 'Generated', draft: 'Draft', in_review: 'In review', approved: 'Ready to publish', scheduled: 'Planned', published: 'Published', archived: 'Archived',
}
const ratioKey = z.enum(['square', 'portrait', 'landscape', 'story'])
export type RatioKey = z.infer<typeof ratioKey>
const choice = z.object({ key: z.string(), label: z.string() })
const place = z.object({ slug: z.string(), name: z.string() })
const photoSchema = z.object({ id: z.string(), url: z.string(), business: z.string(), album: z.string().nullable() })
const designSchema = z.object({
  headline: z.string(), subtitle: z.string(), description: z.string(), footer: z.string(), cta: z.string(), points: z.array(z.string()),
  palette: z.string(), typography: z.string(), hidden: z.array(z.string()), photos: z.array(z.object({ id: z.string(), x: z.number(), y: z.number(), zoom: z.number() })),
})
export type ContentDesign = z.infer<typeof designSchema>
export type DesignText = 'headline' | 'subtitle' | 'description' | 'footer' | 'cta'

const filtersSchema = z.object({
  period: z.string(), from: z.string(), to: z.string(), metric: z.string(), location: z.string(), category: z.string(), size: z.number(),
  supplier: z.string(), album: z.string(), service: z.string(), event: z.string(), milestone: z.string(),
  left_out: z.array(z.object({ supplier: z.string(), reason: z.string() })),
}).partial()
export type ContentFilters = z.infer<typeof filtersSchema>

const templateSchema = z.object({
  id: z.string(), name: z.string(), description: z.string().nullable(), layout: z.string(), palette: z.string(), typography: z.string(), hidden_sections: z.array(z.string()),
  built_in: z.boolean(), deleted: z.boolean(), posts_count: z.number().optional(), sample_url: z.string(),
})
export type ContentTemplate = z.infer<typeof templateSchema>

const postSchema = z.object({
  id: z.string(), title: z.string(), category: z.string(), category_label: z.string(), type: z.string(), type_label: z.string(), status: z.enum(CONTENT_STATUSES), ratio: ratioKey, version: z.number(),
  author: z.string().nullable(), scheduled_for: z.string().nullable(), published_at: z.string().nullable(), created_at: z.string().nullable(), updated_at: z.string().nullable(), thumbnail_url: z.string(),
})
export type ContentPost = z.infer<typeof postSchema>

const period = z.object({ from: z.string(), to: z.string(), label: z.string() }).nullish()
const value = z.union([z.number(), z.string()]).nullable()
const factsSchema = z.object({
  shape: z.enum(['ranking', 'stats', 'supplier', 'category', 'location', 'message', 'points']),
  basis: z.string().nullable(), ordered: z.boolean().optional(),
  entries: z.array(z.object({ place: z.number(), supplier: z.string().nullable(), name: z.string(), category: z.string().nullable(), town: z.string().nullable() })).optional(),
  stats: z.array(z.object({ key: z.string(), label: z.string(), value, rows: z.array(z.object({ name: z.string(), value })) })).optional(),
  supplier: z.object({ name: z.string(), category: z.string().nullable(), town: z.string().nullable(), intro: z.string().nullable(), services: z.array(z.string()) }).optional(),
  item: z.string().nullish(), name: z.string().optional(), count: z.number().optional(), lines: z.array(z.object({ name: z.string(), value })).optional(),
  figure: z.object({ label: z.string(), value }).optional(),
})
export type ContentFacts = z.infer<typeof factsSchema>
const methodologySchema = z.object({
  metric: z.string(), period, compared: z.number().optional(), source: z.string().optional(), calculation: z.string().optional(), rules: z.array(z.string()).optional(), tie_break: z.string().optional(),
  location: z.string().nullish(), category: z.string().nullish(), left_out: z.array(z.object({ name: z.string().nullable(), reason: z.string() })).optional(),
  record: z.array(z.object({ place: z.number().nullable(), name: z.string(), value, previous: z.number().optional() })).optional(),
  figures: z.array(z.object({ key: z.string(), label: z.string(), value, definition: z.string(), source: z.string(), period: z.string(), updated_at: z.string() })).optional(),
  hidden: z.array(z.object({ label: z.string(), reason: z.string() })).optional(),
  generated_at: z.string(),
})
export type ContentMethodology = z.infer<typeof methodologySchema>
const dataSchema = z.object({ facts: factsSchema, methodology: methodologySchema })

const detailSchema = postSchema.extend({
  template: templateSchema, filters: filtersSchema, design: designSchema, photos: z.array(photoSchema), caption: z.string(), caption_style: z.string(), hashtags: z.array(z.string()), public_url: z.string(),
  slides: z.number(), facts: factsSchema, methodology: methodologySchema, editable: z.boolean(), problems: z.array(z.string()), approved_by: z.string().nullable(), approved_at: z.string().nullable(),
  files: z.array(z.object({ ratio: ratioKey, slide: z.number(), width: z.number(), height: z.number(), size_bytes: z.number(), url: z.string() })),
  history: z.array(z.object({ id: z.string(), action: z.string(), note: z.string().nullable(), by: z.string().nullable(), at: z.string().nullable() })),
  publications: z.array(z.object({ channel: z.string(), method: z.string(), published_at: z.string(), url: z.string().nullable(), by: z.string().nullable() })),
})
export type ContentDetail = z.infer<typeof detailSchema>
export type ContentPhoto = z.infer<typeof photoSchema>

const optionsSchema = z.object({
  categories: z.array(choice.extend({ description: z.string() })),
  types: z.array(choice.extend({ category: z.string(), shape: z.string(), filters: z.array(z.string()), starts_empty: z.boolean(), metrics: z.array(choice.extend({ help: z.string() })) })),
  layouts: z.array(z.object({ key: z.string(), shapes: z.array(z.string()), ratios: z.array(ratioKey), photos: z.number(), fields: z.array(z.string()), sections: z.array(choice) })),
  ratios: z.array(z.object({ key: ratioKey, width: z.number(), height: z.number() })),
  palettes: z.array(choice.extend({ paper: z.string(), ink: z.string(), accent: z.string() })),
  typography: z.array(choice), caption_styles: z.array(choice), milestones: z.array(choice),
  limits: z.object({ headline: z.number(), subtitle: z.number(), description: z.number(), footer: z.number(), cta: z.number(), points: z.number(), point_length: z.number() }),
  sizes: z.object({ min: z.number(), max: z.number() }),
  locations: z.array(place), supplier_categories: z.array(place), event_types: z.array(place),
})
export type ContentOptions = z.infer<typeof optionsSchema>
export type ContentTypeOption = ContentOptions['types'][number]

const overviewSchema = z.object({
  counts: z.object({ total: z.number(), drafts: z.number(), in_review: z.number(), ready: z.number(), scheduled: z.number(), published: z.number(), archived: z.number() }),
  last_generated_at: z.string().nullable(), recent: z.array(postSchema), attention: z.array(z.object({ id: z.string(), title: z.string(), status: z.enum(CONTENT_STATUSES) })),
  businesses: z.object({ published: z.number(), agreed: z.number() }),
})
const candidateSchema = z.object({
  id: z.string(), name: z.string(), category: z.string().nullable(), town: z.string().nullable(),
  albums: z.array(z.object({ id: z.string(), title: z.string() })).optional(), services: z.array(z.object({ id: z.string(), title: z.string() })).optional(),
})
export type ContentCandidate = z.infer<typeof candidateSchema>
const meta = z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() })

const BASE = '/admin/content'
export const contentKey = ['admin', 'content'] as const
export const contentPostUrl = (id: string) => `/admin/content/posts/${encodeURIComponent(id)}`
const post = (id: string) => `${BASE}/posts/${encodeURIComponent(id)}`

async function call<T>(request: Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return z.object({ data: schema }).parse((await request).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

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

export const getContentOverview = () => call(api.get(`${BASE}/overview`), overviewSchema)
export const getContentOptions = () => call(api.get(`${BASE}/options`), optionsSchema)
export const checkContentData = (type: string, filters: ContentFilters) => call(api.post(`${BASE}/data`, { type, filters }), dataSchema)
export const listContentSuppliers = (params: { type: string; q?: string; id?: string; period?: string; from?: string; to?: string }) => call(api.get(`${BASE}/suppliers`, { params }), z.array(candidateSchema))

export type ContentListFilters = Partial<Record<'status' | 'category' | 'type' | 'q' | 'from' | 'to' | 'sort' | 'direction', string>>
export async function listContent(filters: ContentListFilters, page: number) {
  try {
    return z.object({ data: z.array(postSchema), meta }).parse((await api.get(`${BASE}/posts`, { params: { ...filters, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

export const createContent = (input: { type: string; filters: ContentFilters; template: string; ratio: RatioKey }) => call(api.post(`${BASE}/posts`, input), detailSchema)
export const getContent = (id: string) => call(api.get(post(id)), detailSchema)
export type ContentChanges = { version: number; title: string; template: string; ratio: RatioKey; design: ContentDesign; caption: string; caption_style: string; hashtags: string[] }
export const updateContent = (id: string, input: ContentChanges) => call(api.patch(post(id), input), detailSchema)
export const refreshContent = (id: string, input: { version: number; filters: ContentFilters }) => call(api.put(`${post(id)}/data`, input), detailSchema)
export const writeCaption = (id: string, input: { style: string; headline: string; subtitle: string }) => call(api.post(`${post(id)}/caption`, input), z.object({ caption: z.string(), hashtags: z.array(z.string()) }))
export const duplicateContent = (id: string) => call(api.post(`${post(id)}/duplicate`), detailSchema)
export type ContentStep = 'submit' | 'return' | 'approve' | 'reopen' | 'schedule' | 'publish' | 'archive' | 'restore'
/** Approving draws every size, which takes a while. */
export const contentStep = (id: string, step: ContentStep, input: { version: number; note?: string; scheduled_for?: string | null; published_at?: string; url?: string | null }) =>
  call(api.post(`${post(id)}/${step}`, input, { timeout: 120_000 }), detailSchema)
export const drawContentPreview = (id: string, input: { template: string; ratio: RatioKey; slide: number; design: ContentDesign }) =>
  picture(api.post(`${post(id)}/preview`, input, { responseType: 'blob', timeout: 60_000 }))
export const downloadContent = (id: string, ratio: RatioKey, slide: number, format: 'png' | 'jpg') =>
  picture(api.get(`${post(id)}/images/${ratio}/${slide}`, { params: { format }, responseType: 'blob', timeout: 60_000 }))
export async function listContentPhotos(id: string, q: string, page: number) {
  try {
    return z.object({ data: z.array(photoSchema), meta: meta.omit({ per_page: true }) }).parse((await api.get(`${post(id)}/photos`, { params: { q: q || undefined, page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

const template = (id: string) => `${BASE}/templates/${encodeURIComponent(id)}`
export const listContentTemplates = () => call(api.get(`${BASE}/templates`), z.array(templateSchema))
export const duplicateContentTemplate = (id: string) => call(api.post(`${template(id)}/duplicate`), templateSchema)
export const updateContentTemplate = (id: string, input: Partial<Pick<ContentTemplate, 'name' | 'description' | 'palette' | 'typography' | 'hidden_sections'>>) => call(api.patch(template(id), input), templateSchema)
export async function deleteContentTemplate(id: string): Promise<void> {
  try { await api.delete(template(id)) } catch (error) { throw toApiError(error) }
}

/** "2027-01-20T12:00", the Manila time a datetime field shows. */
export const manilaInput = (value: string | Date) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(value)).replace(' ', 'T')

/** What is still missing before the data can be read. */
export function missingFilters(type: ContentTypeOption, filters: ContentFilters): string[] {
  const missing: string[] = []
  if (type.filters.includes('supplier') && !filters.supplier) missing.push('choose a business')
  if (type.filters.includes('album') && filters.supplier && !filters.album) missing.push('choose an album')
  if (type.filters.includes('service') && filters.supplier && !filters.service) missing.push('choose a service')
  if (type.key === 'category_highlight' && !filters.category) missing.push('choose a service')
  if (type.key === 'location_highlight' && !filters.location) missing.push('choose a town')
  if (type.filters.includes('milestone') && !filters.milestone) missing.push('choose a figure')
  if (type.filters.includes('period') && filters.period === 'custom' && !(filters.from && filters.to)) missing.push('choose the first and last day')
  return missing
}
