import { z } from 'zod'
import { api, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'
import { AVAILABILITY_STATUSES, type AvailabilityStatus } from '@/lib/availability'
import { decisionSchema } from '@/lib/moderation'
import { threadSummarySchema } from '@/lib/inquiry-thread-summary'

const imageSchema = z.object({ processing_status: z.enum(['pending', 'processing', 'ready', 'failed']), url: z.string().nullable() }).nullable()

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
  logo: imageSchema,
  cover: imageSchema,
  status: z.string(),
  /** The owner took it offline and can put it back (WP-9.20); an unpublished business without it was taken offline by an admin. */
  paused: z.boolean().optional(),
  verification_status: z.string(),
  role: z.string().nullable(),
  categories: z.array(z.object({ slug: z.string(), name: z.string(), is_primary: z.boolean(), is_active: z.boolean(), presentation: z.string().default('gallery') })),
  service_areas: z.array(
    z.object({ slug: z.string(), name: z.string(), type: z.string(), province: z.string().nullable(), is_active: z.boolean(), hidden_by_plan: z.boolean().optional() }),
  ),
  event_types: z.array(z.object({ slug: z.string(), name: z.string() })),
  /** Decisions by foreventsPh that apply now, with the reason (BR-316). */
  decisions: z.array(decisionSchema).default([]),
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
    // Photos in albums linked to a service, and the team size (audit 2026-12-24).
    catalog_photos: z.object({ max: z.number().int().nullable(), used: z.number().int() }).optional(),
    team_members: z.object({ max: z.number().int().nullable() }).optional(),
  }),
  features: z.object({
    analytics_level: z.string(),
    featured_eligible: z.boolean(),
    leads_matching: z.boolean(),
  }),
})

/** Service/package specs (WP-2.13): attribute key => value, display only. */
const specsSchema = z.record(z.string(), z.union([z.string(), z.array(z.string()), z.number(), z.boolean(), z.null()])).nullable().default(null)

const serviceSchema = z.object({
  id: z.string().length(26),
  name: z.string(),
  description: z.string().nullable(),
  category: z.object({ slug: z.string(), name: z.string() }).nullable(),
  price_from: z.string().nullable(),
  price_to: z.string().nullable(),
  price_unit: z.string().nullable(),
  specs: specsSchema,
  is_active: z.boolean(),
  /** An admin took it offline: it can be edited, not shown. */
  removed: z.boolean().optional(),
  sort_order: z.number().int(),
  created_at: z.string().nullable(),
  updated_at: z.string().nullable(),
})

const inquirySchema = z.object({
  id: z.string().length(26),
  contact: z.object({
    name: z.string(),
    email: z.string().nullable(),
    mobile: z.string().nullable(),
    preferred_method: z.string().nullable(),
    /** The business is suspended: name, email and mobile are left out. */
    hidden: z.boolean().optional(),
    /** The retention period is over: the name is only a placeholder. */
    erased: z.boolean().optional(),
  }),
  event: z.object({
    type: z.string().nullable(),
    date: z.string().nullable(),
    time: z.string().nullish(),
    location: z.string().nullable(),
    guest_count: z.number().int().nullable(),
    budget: z.string().nullable(),
  }),
  message: z.string(),
  status: z.enum(['new', 'viewed', 'responded', 'closed']),
  outcome: z.enum(['booked', 'not_booked', 'no_response', 'spam']).nullable(),
  viewed_at: z.string().nullable(),
  responded_at: z.string().nullable(),
  closed_at: z.string().nullable(),
  created_at: z.string().nullable(),
  thread: threadSummarySchema,
  /** About a full event package (WP-8.2); `plan` once the customer started the event with this business. */
  full_package: z.object({ name: z.string(), plan: z.string().nullable() }).nullable(),
})

const inquiryPageSchema = z.object({
  data: z.array(inquirySchema),
  meta: z.object({
    current_page: z.number().int(),
    last_page: z.number().int(),
    per_page: z.number().int(),
    total: z.number().int(),
    /** Held back by the spam check, whatever the filter. */
    filtered: z.number().int().optional(),
    /** Opened before, with a customer message nobody read yet; whatever the filter. */
    unread_messages: z.number().int().optional(),
    /** Opened, never marked as answered, without an unread message; whatever the filter. */
    unanswered: z.number().int().optional(),
  }),
})

/** Lead inbox (WP-3.2): limited fields only; the customer's contact only once they shared it (§8.5, WP-3.4). */
export const LEAD_STATUSES = ['delivered', 'viewed', 'responded', 'declined', 'expired'] as const
/** The supplier's own proposal for a lead (WP-3.3). Totals come from the server (BR-183). */
const proposalItemSchema = z.object({ description: z.string(), quantity: z.string(), unit_price: z.string(), line_total: z.string() })
const proposalSchema = z.object({
  id: z.string().length(26),
  status: z.enum(['draft', 'sent', 'viewed', 'accepted', 'declined', 'expired', 'withdrawn']),
  title: z.string(),
  summary: z.string().nullable(),
  exclusions: z.string().nullable(),
  availability: z.enum(['available', 'needs_confirmation']).nullable(),
  photos: z.array(z.string()),
  items: z.array(proposalItemSchema),
  total_amount: z.string(),
  currency: z.literal('PHP'),
  valid_until: z.string(),
  terms_note: z.string().nullable(),
  sent_at: z.string().nullable(),
  viewed_at: z.string().nullable(),
  accepted_at: z.string().nullable(),
  declined_at: z.string().nullable(),
  decline_reason: z.string().nullable(),
  withdrawn_at: z.string().nullable(),
  expired_at: z.string().nullable(),
  updated_at: z.string().nullable(),
})
export const LEAD_DECLINE_REASONS = ['not_available', 'outside_area', 'budget_too_low', 'not_a_fit', 'other'] as const
const leadSchema = z.object({
  id: z.string().length(26),
  status: z.enum(LEAD_STATUSES),
  /** This business applied to an open job (WP-8.1); otherwise matching sent it. */
  applied: z.boolean().default(false),
  category: z.string().nullable(),
  event_type: z.string().nullable(),
  event_date: z.string().nullable(),
  event_time: z.string().nullish(),
  location: z.string().nullable(),
  guest_count: z.number().int().nullable(),
  budget_band: z.string().nullable(),
  requested_services: z.array(z.string()),
  notes: z.string().nullable(),
  received_at: z.string(),
  viewed_at: z.string().nullable(),
  responded_at: z.string().nullable(),
  declined_at: z.string().nullable(),
  decline_reason: z.enum(LEAD_DECLINE_REASONS).nullable(),
  /** Filled only after the customer accepted this supplier's proposal or chose "Share my contact" (WP-3.4, BR-171). */
  shared_contact: z.object({
    name: z.string(),
    email: z.string(),
    mobile: z.string().nullable(),
    shared_at: z.string(),
    shared_via: z.enum(['proposal_accepted', 'customer_shared']),
  }).nullable(),
  /** The business is suspended, so `shared_contact` stays empty even after the customer shared it. */
  contact_hidden: z.boolean().optional(),
  proposal: proposalSchema.nullable(),
  /** Messages with the customer about the offer (WP-8.3); null before the first offer. */
  thread: threadSummarySchema.optional(),
})
const leadPageSchema = z.object({ data: z.array(leadSchema), meta: inquiryPageSchema.shape.meta.extend({ needs_verification: z.boolean().optional() }) })

const packageDetailsSchema = z.object({
  price_basis: z.string().nullable().default(null),
  exclusions: z.array(z.string()).default([]),
  extra_charges: z.string().nullable().default(null),
  duration: z.string().nullable().default(null),
  turnaround: z.string().nullable().default(null),
  areas: z.string().nullable().default(null),
  terms: z.string().nullable().default(null),
})
const packageSchema = z.object({
  id: z.string().length(26),
  name: z.string(),
  description: z.string().nullable(),
  category: z.object({ slug: z.string(), name: z.string() }).nullable(),
  service: z.object({ id: z.string().length(26), name: z.string() }).nullable(),
  /** The event a full event package covers (WP-8.2), with the album that shows one. */
  full_event: z.object({ slug: z.string(), name: z.string() }).nullable(),
  album: z.object({ id: z.string(), title: z.string() }).nullable(),
  /** What it still needs to show in Full packages. */
  missing: z.array(z.string()),
  price_type: z.enum(['fixed', 'starting_at', 'range', 'on_request']),
  price_from: z.string().nullable(),
  price_to: z.string().nullable(),
  price_unit: z.string().nullable().default(null),
  /** The unit in words, or the supplier's own words. */
  price_basis: z.string().nullable().default(null),
  min_guests: z.number().int().nullable(),
  max_guests: z.number().int().nullable(),
  inclusions: z.array(z.string()),
  details: packageDetailsSchema.prefault({}),
  /** Suppliers asked for a whole event who did not answer: customers do not see the package before that. */
  waiting_for: z.number().int().default(0),
  specs: specsSchema,
  is_active: z.boolean(),
  /** An admin took it offline: it can be edited, not shown. */
  removed: z.boolean().optional(),
  sort_order: z.number().int(),
  created_at: z.string().nullable(),
  updated_at: z.string().nullable(),
})

export type Business = z.infer<typeof businessSchema>
export type Entitlements = z.infer<typeof entitlementsSchema>
export type SupplierService = z.infer<typeof serviceSchema>
export type SupplierPackage = z.infer<typeof packageSchema>
export type SupplierInquiry = z.infer<typeof inquirySchema>
export type SupplierInquiryPage = z.infer<typeof inquiryPageSchema>
export type SupplierLead = z.infer<typeof leadSchema>
export type SupplierLeadPage = z.infer<typeof leadPageSchema>
export type LeadDeclineReason = (typeof LEAD_DECLINE_REASONS)[number]
export type SupplierProposal = z.infer<typeof proposalSchema>
export type ProposalInput = {
  title: string
  summary: string | null
  exclusions: string | null
  availability: SupplierProposal['availability']
  photos: string[]
  valid_until: string
  terms_note: string | null
  items: { description: string; quantity: string; unit_price: string }[]
}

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

export type ServiceInput = {
  category: string
  name: string
  description: string | null
  price_from: string | null
  price_to: string | null
  price_unit: string | null
  specs?: Record<string, string | string[] | number | boolean | null> | null
  is_active?: boolean
}

export type PackageInput = {
  category: string | null
  service: string | null
  /** Slug of the event it covers whole; then `album` is needed. */
  full_event: string | null
  album: string | null
  name: string
  description: string | null
  price_type: 'fixed' | 'starting_at' | 'range' | 'on_request'
  price_from: string | null
  price_to: string | null
  price_unit: string | null
  min_guests: number | null
  max_guests: number | null
  inclusions: string[]
  /** Sent whole: it replaces what was saved. */
  details: z.infer<typeof packageDetailsSchema>
  specs?: Record<string, string | string[] | number | boolean | null> | null
  is_active?: boolean
}

export type SelectionKind = 'categories' | 'service-areas' | 'event-types'

/** Categories per business (mirrors the API rule). */
export const MAX_CATEGORIES = 5

export const businessKey = (id: string) => ['supplier', 'business', id] as const
export const entitlementsKey = (id: string) => ['supplier', 'business', id, 'entitlements'] as const
export const servicesKey = (id: string) => ['supplier', 'business', id, 'services'] as const
export const packagesKey = (id: string) => ['supplier', 'business', id, 'packages'] as const
export const inquiriesKey = (id: string) => ['supplier', 'business', id, 'inquiries'] as const
export const leadsKey = (id: string) => ['supplier', 'business', id, 'leads'] as const

const base = (id: string) => `/supplier/businesses/${encodeURIComponent(id)}`

async function call<T>(run: () => Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return z.object({ data: schema }).parse((await run()).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const getBusiness = (id: string) => call(() => api.get(base(id)), businessSchema)
/** The signed-in supplier becomes the owner; the rest of the profile is filled in afterwards. */
export const createBusiness = (name: string) => call(() => api.post('/supplier/businesses', { name }), businessSchema)
export const askBusinessReview = (id: string, decision: string, message: string) => call(() => api.post(`${base(id)}/decisions/${decision}/review`, { message }), businessSchema)
export const updateBusiness = (id: string, input: ProfileInput) => call(() => api.patch(base(id), input), businessSchema)

/** Soft delete, owner only; the server checks the typed name (case and outer spaces ignored). */
export async function deleteBusiness(id: string, confirmName: string) {
  try {
    await api.delete(base(id), { data: { confirm_name: confirmName } })
  } catch (error) {
    throw toApiError(error)
  }
}

/** Offline for a while and back, by the owner (WP-9.20). */
export const setBusinessPaused = (id: string, paused: boolean) => call(() => api.put(`${base(id)}/paused`, { paused }), z.object({ status: z.string(), paused: z.boolean() }))

/** The business's own calendar (BR-097, WP-9.50), from today on. A date that is not in it is "not set". */
const calendarSchema = z.object({
  /** How many events the business takes in one day; null: it does not count bookings (WP-9.51). */
  events_per_day: z.number().int().nullable(),
  dates: z.array(z.object({
    date: z.string(), status: z.enum(AVAILABILITY_STATUSES), private_notes: z.string().nullable(), bookings: z.number().int(),
    /** The freest status its bookings allow. */
    from_bookings: z.enum(AVAILABILITY_STATUSES),
  })),
})
export type SupplierCalendarData = z.infer<typeof calendarSchema>
export type CalendarDay = SupplierCalendarData['dates'][number]
/** `status: null` clears the dates; without `private_notes` their notes stay. */
export type AvailabilityChange = { dates: string[]; status: AvailabilityStatus | null; private_notes?: string | null; keep_unavailable?: boolean }
export const availabilityKey = (id: string) => ['supplier', 'business', id, 'availability'] as const
export const getAvailability = (id: string) => call(() => api.get(`${base(id)}/availability`), calendarSchema)
export const setAvailability = (id: string, input: AvailabilityChange) => call(() => api.put(`${base(id)}/availability`, input), calendarSchema)
/** One booking more or less; the status follows. */
export const bookDate = (id: string, input: { date: string; change: 1 | -1; private_notes?: string | null }) => call(() => api.post(`${base(id)}/availability/bookings`, input), calendarSchema)
export const setEventsPerDay = (id: string, events_per_day: number | null) => call(() => api.put(`${base(id)}/availability/events-per-day`, { events_per_day }), calendarSchema)

/** Replaces a whole selection; for categories the first slug becomes the primary category. */
export function replaceSelection(id: string, kind: SelectionKind, slugs: string[]) {
  const field = kind.replace('-', '_')
  return call(() => api.put(`${base(id)}/${kind}`, { [field]: slugs }), businessSchema)
}

export const getEntitlements = (id: string) => call(() => api.get(`${base(id)}/entitlements`), entitlementsSchema)

export const getServices = (id: string) => call(() => api.get(`${base(id)}/services`), z.array(serviceSchema))
export const createService = (id: string, input: ServiceInput) =>
  call(() => api.post(`${base(id)}/services`, input), serviceSchema)
export const updateService = (id: string, serviceId: string, input: Partial<ServiceInput>) =>
  call(() => api.patch(`${base(id)}/services/${encodeURIComponent(serviceId)}`, input), serviceSchema)
export async function deleteService(id: string, serviceId: string) {
  try {
    await api.delete(`${base(id)}/services/${encodeURIComponent(serviceId)}`)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function getInquiries(id: string, filters: { status?: SupplierInquiry['status']; page?: number; inquiry?: string; filtered?: boolean } = {}): Promise<SupplierInquiryPage> {
  try {
    return inquiryPageSchema.parse((await api.get(`${base(id)}/inquiries`, { params: { inquiry: filters.inquiry, filtered: filters.filtered ? 1 : undefined, status: filters.status, page: filters.page && filters.page > 1 ? filters.page : undefined } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Moves an inquiry the spam check held back into the inbox. */
export const moveInquiryToInbox = (id: string, inquiryId: string) =>
  call(() => api.post(`${base(id)}/inquiries/${encodeURIComponent(inquiryId)}/inbox`), inquirySchema)

export const updateInquiryStatus = (
  id: string,
  inquiryId: string,
  status: SupplierInquiry['status'],
  outcome?: SupplierInquiry['outcome'],
) => call(
  () => api.patch(`${base(id)}/inquiries/${encodeURIComponent(inquiryId)}`, { status, ...(outcome ? { outcome } : {}) }),
  inquirySchema,
)

export async function getLeads(id: string, filters: { status?: SupplierLead['status']; page?: number } = {}): Promise<SupplierLeadPage> {
  try {
    return leadPageSchema.parse((await api.get(`${base(id)}/leads`, { params: { status: filters.status, page: filters.page && filters.page > 1 ? filters.page : undefined } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Opening a lead marks it viewed on the server (first open only). */
export const getLead = (id: string, leadId: string) => call(() => api.get(`${base(id)}/leads/${encodeURIComponent(leadId)}`), leadSchema)

/** Declining is always free (FR-08). */
export const declineLead = (id: string, leadId: string, reason: LeadDeclineReason | null) =>
  call(() => api.post(`${base(id)}/leads/${encodeURIComponent(leadId)}/decline`, reason ? { reason } : {}), leadSchema)

/** Proposal for a lead (WP-3.3): each call answers with the updated lead. */
const proposalUrl = (id: string, leadId: string) => `${base(id)}/leads/${encodeURIComponent(leadId)}/proposal`
export const saveProposal = (id: string, leadId: string, input: ProposalInput) => call(() => api.put(proposalUrl(id, leadId), input), leadSchema)
export const sendProposal = (id: string, leadId: string) => call(() => api.post(`${proposalUrl(id, leadId)}/send`), leadSchema)
export const withdrawProposal = (id: string, leadId: string) => call(() => api.post(`${proposalUrl(id, leadId)}/withdraw`), leadSchema)

export const getPackages = (id: string) => call(() => api.get(`${base(id)}/packages`), z.array(packageSchema))
export const createPackage = (id: string, input: PackageInput) =>
  call(() => api.post(`${base(id)}/packages`, input), packageSchema)
export const updatePackage = (id: string, packageId: string, input: Partial<PackageInput>) =>
  call(() => api.patch(`${base(id)}/packages/${encodeURIComponent(packageId)}`, input), packageSchema)
export async function deletePackage(id: string, packageId: string) {
  try {
    await api.delete(`${base(id)}/packages/${encodeURIComponent(packageId)}`)
  } catch (error) {
    throw toApiError(error)
  }
}

/** Every service or package, in the new order. */
export async function reorderOfferings(id: string, kind: 'services' | 'packages', ids: string[]) {
  try {
    await api.patch(`${base(id)}/${kind}/reorder`, { [kind]: ids })
  } catch (error) {
    throw toApiError(error)
  }
}

export async function uploadBusinessImage(id: string, kind: 'logo' | 'cover', file: File, rightsAttested: boolean) {
  const body = new FormData()
  body.append('image', file)
  body.append('rights_attested', rightsAttested ? '1' : '0')
  return call(() => api.post(`${base(id)}/${kind}`, body, { timeout: UPLOAD_TIMEOUT }), businessSchema)
}
