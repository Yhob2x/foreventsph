import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { AVAILABILITY_STATUSES } from '@/lib/availability'
import { searchTokenFor } from '@/lib/public/search-session'

/** What a supplier said about the customer's own date (BR-097). */
const availabilitySchema = z.enum([...AVAILABILITY_STATUSES, 'not_set'])
const placeSchema = z.object({ slug: z.string(), name: z.string(), parent: z.object({ slug: z.string(), name: z.string() }).nullable().optional() })
const categorySchema = z.object({ slug: z.string(), name: z.string(), icon_key: z.string().nullable().optional() })
const contactSchema = z.object({
  email: z.string().nullable().optional(), phone: z.string().nullable().optional(),
  facebook: z.string().nullable().optional(), instagram: z.string().nullable().optional(),
  tiktok: z.string().nullable().optional(), website: z.string().nullable().optional(), address: z.string().nullable().optional(),
  messenger_url: z.string().url().nullable().optional(),
})
/** An accepted album credit (WP-2.17): public card fields only. */
export const collaboratorSchema = z.object({ id: z.string(), name: z.string(), slug: z.string(), logo_url: z.string().url().nullable(), role: z.string().nullable() })
/** A service or package spec as labeled by the API (WP-2.13); display only. */
const specSchema = z.object({ label: z.string(), value: z.string(), unit: z.string().nullable() })
/** The optional details of a package (WP-9.17). */
const packageDetailsSchema = z.object({
  exclusions: z.array(z.string()).default([]), extra_charges: z.string().nullable().default(null), duration: z.string().nullable().default(null),
  turnaround: z.string().nullable().default(null), areas: z.string().nullable().default(null), terms: z.string().nullable().default(null),
})
export const supplierSchema = z.object({
  slug: z.string(), name: z.string(), tagline: z.string().nullable().optional(), description: z.string().nullable().optional(),
  years_in_business: z.number().nullable().optional(), verification_status: z.string().nullable().optional(),
  /** Only on a list for one date. */
  availability: availabilitySchema.optional(),
  /** Profile only: its calendar says something from today on. */
  has_calendar: z.boolean().default(false),
  // Factual badges, Verified first (recognition audit R-2); each description is its rule.
  badges: z.array(z.object({ key: z.string(), label: z.string(), description: z.string() })).default([]),
  published_at: z.string().nullable().optional(), min_package_price: z.union([z.string(), z.number()]).nullable().optional(), min_package_price_basis: z.string().nullable().optional(),
  public_portfolio_count: z.number().int().default(0),
  // Real totals and four photos for the card (WP-2.3); display only, never ranking.
  appreciations: z.number().int().nonnegative().default(0), saves: z.number().int().nonnegative().default(0),
  views: z.number().int().nonnegative().default(0), preview_photos: z.array(z.object({ url: z.string(), srcset: z.string().nullable().optional() })).default([]), base_location: placeSchema.nullable().optional(),
  service_areas: z.array(placeSchema).default([]), categories: z.array(categorySchema).default([]),
  event_types: z.array(z.object({ slug: z.string(), name: z.string() })).default([]),
  services: z.array(z.object({ name: z.string(), description: z.string().nullable().optional(), category: categorySchema.nullable().optional(), price_from: z.union([z.string(), z.number()]).nullable().optional(), price_to: z.union([z.string(), z.number()]).nullable().optional(), price_unit: z.string().nullable().optional(), specs: z.array(specSchema).default([]), cover: z.object({ url: z.string().url(), srcset: z.string().nullable() }).nullable().default(null) })).default([]),
  // `full_event` names the event a package covers whole; `album` has its photos and credited suppliers (WP-8.2).
  packages: z.array(z.object({ id: z.string().optional(), full_event: z.string().nullable().optional(), album: z.string().nullable().optional(), name: z.string(), description: z.string().nullable().optional(), category: categorySchema.nullable().optional(), service: z.string().nullable().optional(), price_type: z.string().nullable().optional(), price_from: z.union([z.string(), z.number()]).nullable().optional(), price_to: z.union([z.string(), z.number()]).nullable().optional(), min_guests: z.number().nullable().optional(), max_guests: z.number().nullable().optional(), inclusions: z.array(z.string()).default([]), price_unit: z.string().nullable().default(null), price_basis: z.string().nullable().default(null), details: packageDetailsSchema.prefault({}), specs: z.array(specSchema).default([]) })).default([]),
  // Photos and video links (WP-2.10). A video has no image: it shows a placeholder tile and plays in the viewer.
  portfolio: z.array(z.object({ id: z.string().optional(), type: z.enum(['image', 'video_link']).default('image'), video: z.object({ provider: z.string(), embed_url: z.string().url() }).nullable().default(null), album: z.object({ id: z.string(), title: z.string() }).nullable().default(null), appreciations: z.number().int().nonnegative().default(0), views: z.number().int().nonnegative().default(0), appreciated: z.boolean().default(false), caption: z.string().nullable().optional(), alt_text: z.string().nullable().optional(), image_url: z.string().url().nullable(), srcset: z.string().nullable().optional(), width: z.number().nullable().optional(), height: z.number().nullable().optional() })).default([]),
  albums: z.array(z.object({ id: z.string(), title: z.string(), description: z.string().nullable(), event_type: z.object({ slug: z.string(), name: z.string() }).nullable(), location: z.string().nullable(), event_month: z.string().nullable(), category: z.object({ slug: z.string(), name: z.string() }).nullable(), cover: z.object({ url: z.string().url(), srcset: z.string().nullable() }).nullable(), items: z.array(z.string()), count: z.number().int(), layout: z.enum(['gallery', 'pairs']).default('gallery'), tags: z.array(z.string()).default([]), collaborators: z.array(collaboratorSchema).default([]) })).default([]),
  // Other suppliers' albums that credit this one (WP-2.17).
  collaborations: z.array(z.object({ album: z.object({ id: z.string(), title: z.string(), photo: z.string().nullable() }), cover: z.object({ url: z.string().url().nullable(), srcset: z.string().nullable() }).nullable(), owner: z.object({ name: z.string(), slug: z.string() }), role: z.string().nullable() })).default([]),
  logo_url: z.string().url().nullable().optional(), cover_url: z.string().url().nullable().optional(), cover_srcset: z.string().nullable().optional(), contact: contactSchema.default({}),
  // The active consent wording from the server; none means inquiries are closed for now.
  inquiry_consent: z.string().nullable().default(null),
  // WP-2.12: profile emphasis from the primary category, and details as stated by the supplier.
  presentation: z.enum(['gallery', 'menu', 'venue', 'catalog', 'performer']).catch('gallery').default('gallery'),
  // The share card design suggested for the main category (WP-2.14); profile only.
  share_template: z.enum(['editorial', 'minimalist', 'modern', 'luxury', 'bold']).optional().catch(undefined),
  highlights: z.array(z.string()).default([]),
  attributes: z.array(z.object({ category: z.object({ slug: z.string(), name: z.string() }), items: z.array(z.object({ key: z.string(), label: z.string(), values: z.array(z.string()) })) })).default([]),
})
export type PublicSupplier = z.infer<typeof supplierSchema>
export const categorySchemaPublic = z.object({
  slug: z.string(), name: z.string(), description: z.string().nullable(), icon_key: z.string().nullable(), published_supplier_count: z.number().int(),
  presentation: z.string().default('gallery'),
  // Category page only (WP-2.12, §6): the guests filter and the filterable details.
  guest_filter: z.boolean().default(false),
  filters: z.array(z.object({ key: z.string(), label: z.string(), value_type: z.string(), options: z.array(z.object({ key: z.string(), label: z.string() })) })).default([]),
})
export type PublicCategory = z.infer<typeof categorySchemaPublic>
export type PublicLocation = { slug: string; name: string; type: string; parent?: { slug: string; name: string } | null }
/** What the API says about a search (WP-9.8): how it was read, and ways on from it. Sent with `q` only. */
export const searchInfoSchema = z.object({
  id: z.string().nullable(),
  query: z.string(),
  used: z.string(),
  corrected: z.boolean(),
  suggestion: z.string().nullable(),
  total: z.number().int().nonnegative(),
  related_categories: z.array(z.object({ slug: z.string(), name: z.string() })),
  related_searches: z.array(z.string()),
})
export type SearchInfo = z.infer<typeof searchInfoSchema>
const pageSchema = z.object({
  data: z.array(supplierSchema),
  links: z.object({ first: z.string().nullable(), last: z.string().nullable(), prev: z.string().nullable(), next: z.string().nullable() }).optional(),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number(), search: searchInfoSchema.optional() }),
})
export type SupplierPage = z.infer<typeof pageSchema>
export type DiscoveryFilters = { q?: string; exact?: string; packages?: string; category?: string; location?: string; event?: string; date?: string; availability?: string; min_price?: string; max_price?: string; verified?: string; guests?: string; attr?: string; sort?: 'relevance' | 'newest' | 'price_low' | 'price_high' | 'most_viewed'; page?: number }

async function get<T>(path: string, schema: z.ZodType<T>, params?: Record<string, string | number | boolean | undefined>) {
  try { return schema.parse((await api.get(path, { params })).data) } catch (error) { throw toApiError(error) }
}
export const discoveryKeys = {
  list: (filters: DiscoveryFilters) => ['public-suppliers', filters] as const,
  detail: (slug: string) => ['public-supplier', slug] as const,
  preview: (id: string) => ['supplier-preview', id] as const,
  calendar: (slug: string, month: string) => ['public-supplier', slug, 'calendar', month] as const,
  category: (slug: string) => ['public-category', slug] as const,
  location: (slug: string) => ['public-location', slug] as const,
}
export const cleanFilters = (filters: DiscoveryFilters) => ({
  q: filters.q || undefined, exact: (filters.q && filters.exact) || undefined, packages: filters.packages || undefined, category: filters.category || undefined, location: filters.location || undefined, event: filters.event || undefined, date: filters.date || undefined, availability: (filters.date && filters.availability) || undefined,
  min_price: filters.min_price || undefined, max_price: filters.max_price || undefined, guests: filters.guests || undefined, attr: filters.attr || undefined,
  verified: filters.verified === '' ? undefined : filters.verified, sort: filters.sort || undefined,
  page: filters.page ?? 1, per_page: 12,
})
export const listSuppliers = (filters: DiscoveryFilters = {}) => get('/suppliers', pageSchema, cleanFilters(filters))
/** What the supplier said about one date; `not_set` means nothing, not that it is free. */
export const getAvailabilityOn = (slug: string, date: string) => get(`/suppliers/${encodeURIComponent(slug)}/availability`, z.object({ data: z.object({ status: availabilitySchema }) }).transform(v => v.data.status), { date })
export const getSupplier = (slug: string) => get(`/suppliers/${encodeURIComponent(slug)}`, z.object({ data: supplierSchema }).transform(v => v.data))
const calendarDaysSchema = z.array(z.object({ date: z.string(), status: z.enum(AVAILABILITY_STATUSES) }))
/** The dates of one month the supplier said something about. A preview reads the team's own calendar: the page may not be online. */
export const getSupplierCalendar = (slug: string, month: string, preview?: string) => preview
  ? get(`/supplier/businesses/${preview}/availability`, z.object({ data: z.object({ dates: calendarDaysSchema }) }).transform(v => v.data.dates))
  : get(`/suppliers/${encodeURIComponent(slug)}/calendar`, z.object({ data: calendarDaysSchema }).transform(v => v.data), { month })
/** The same profile for its own team, also while it is not online (WP-9.35). */
export const getSupplierPreview = (id: string) => get(`/supplier/businesses/${id}/preview`, z.object({ data: supplierSchema }).transform(v => v.data))

const inquiryResultSchema = z.object({ id: z.string().length(26), saved: z.boolean(), spam_flagged: z.boolean(), supplier_name: z.string(), messenger_url: z.string().url() })
export type PublicInquiryInput = {
  contact_name: string
  contact_email?: string
  contact_mobile?: string
  preferred_contact_method: 'messenger'
  event_type?: string
  event_date?: string
  location?: string
  guest_count?: number
  budget?: number
  interest?: string
  /** The picked package itself; its name is in `interest`. */
  package?: string
  message?: string
  /** The customer's event plan it is sent from (WP-6.1); the supplier does not see it. */
  event_plan?: string
  consent: true
}
export async function submitPublicInquiry(slug: string, input: PublicInquiryInput) {
  try {
    return inquiryResultSchema.parse((await api.post(`/suppliers/${encodeURIComponent(slug)}/inquiries`, { ...input, search: searchTokenFor(slug) })).data.data)
  } catch (error) {
    throw toApiError(error)
  }
}
export const getCategory = (slug: string) => get(`/categories/${encodeURIComponent(slug)}`, z.object({ data: categorySchemaPublic }).transform(v => v.data))
export const getLocation = (slug: string) => get(`/locations/${encodeURIComponent(slug)}`, z.object({ data: z.object({ slug: z.string(), name: z.string(), type: z.string(), parent: placeSchema.nullable().optional() }) }).transform(v => v.data))
