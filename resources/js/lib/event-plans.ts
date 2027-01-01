import { z } from 'zod'
import { api, ensureCsrfCookie, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'
import { supplierSchema } from '@/lib/public/discovery'

/** Event planner (WP-6.1, API_DOCUMENTATION §5.26). Private plans, publishing, invites and published plans. */
const named = z.object({ slug: z.string(), name: z.string() })
const meta = z.object({ current_page: z.number(), last_page: z.number(), total: z.number() })
const photoSchema = z.object({
  id: z.string(),
  url: z.string().nullable(),
  srcset: z.string().nullable(),
  alt_text: z.string().nullable(),
  caption: z.string().nullable(),
  supplier: named,
})

/** Mirror the enums of the same name in App\Enums. */
export const planSupplierStatuses = ['suggested', 'shortlisted', 'contacted', 'quoted', 'selected', 'rejected', 'unavailable'] as const
/** Everyone but the owner. */
export const memberRoles = ['administrator', 'editor', 'viewer'] as const
export type PlanMemberRole = (typeof memberRoles)[number]
export const milestoneKinds = ['milestone', 'supplier_deadline', 'payment', 'follow_up'] as const
export const documentCategories = ['quotation', 'contract', 'receipt', 'venue', 'reference', 'other'] as const
export const taskPriorities = ['low', 'normal', 'high'] as const
export const runSheetStatuses = ['pending', 'in_progress', 'done'] as const
export const guestReplies = ['not_invited', 'invited', 'attending', 'maybe', 'declined'] as const
export const planSettings = ['indoor', 'outdoor', 'both'] as const
export const paymentStatuses = ['unpaid', 'partial', 'paid'] as const
const publicationState = z.enum(['private', 'unlisted', 'public', 'hidden'])

const planSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  role: z.enum(['owner', ...memberRoles]),
  owner_name: z.string().nullable(),
  /** The business that runs this event for its owner (WP-8.2). */
  organizer_name: z.string().nullable(),
  next_task: z.object({ title: z.string(), due_date: z.string() }).nullable(),
  event_type: named,
  theme: z.string().nullable(),
  colors: z.array(z.string()),
  event_date: z.string().nullable(),
  event_time: z.string().nullish(),
  is_date_confirmed: z.boolean(),
  /** Negative once the event has passed. */
  days_left: z.number().nullable(),
  location: named.nullable(),
  guest_count: z.number().nullable(),
  budget_total: z.string().nullable(),
  currency: z.string(),
  progress: z.object({ done: z.number(), total: z.number(), percent: z.number() }),
  publication: z.object({ state: publicationState }),
  updated_at: z.string(),
})

const taskSchema = z.object({
  id: z.string(),
  category: z.string(),
  supplier_category: named.nullable(),
  title: z.string(),
  priority: z.enum(taskPriorities),
  notes: z.string().nullable(),
  due_date: z.string().nullable(),
  /** The date moves with the event date until someone sets it by hand. */
  follows_event_date: z.boolean(),
  assignee: z.object({ id: z.string(), name: z.string() }).nullable(),
  completed_at: z.string().nullable(),
})
const milestoneSchema = z.object({
  id: z.string(),
  kind: z.enum(milestoneKinds),
  title: z.string(),
  notes: z.string().nullable(),
  due_date: z.string().nullable(),
  follows_event_date: z.boolean(),
  /** false: an estimated date. */
  is_confirmed: z.boolean(),
  completed_at: z.string().nullable(),
})
/** One entry of the event day. Times are "14:30"; `is_next_day` is for a party that ends after midnight. */
const runSheetSchema = z.object({
  id: z.string(),
  starts_at: z.string(),
  ends_at: z.string().nullable(),
  is_next_day: z.boolean(),
  title: z.string(),
  responsible: z.string().nullable(),
  location: z.string().nullable(),
  notes: z.string().nullable(),
  status: z.enum(runSheetStatuses),
})
/** What the planners wrote down themselves; nobody checked it. */
const paymentSchema = z.object({
  id: z.string(),
  description: z.string(),
  amount: z.string(),
  paid_on: z.string(),
  /** The id of a budget item, or null. */
  budget_item: z.string().nullable(),
  notes: z.string().nullable(),
})
/** The optional fields are for the owner and editors; the server leaves them out for viewers. */
const budgetItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  supplier_category: named.nullable(),
  planned_amount: z.string().nullable(),
  quoted_amount: z.string().nullable().optional(),
  actual_amount: z.string().nullable().optional(),
  paid_amount: z.string().nullable().optional(),
  /** Planned minus what it costs so far; below zero when it costs more. */
  difference: z.string().nullable().optional(),
  payment_status: z.enum(paymentStatuses).optional(),
  quote_notes: z.string().nullable().optional(),
  is_over: z.boolean().optional(),
})
const planSupplierSchema = z.object({
  id: z.string(),
  category: named.nullable(),
  status: z.enum(planSupplierStatuses),
  is_from_copy: z.boolean(),
  /** false: no longer public on foreventsPh; `supplier` is null then. */
  available: z.boolean(),
  supplier: supplierSchema.nullable(),
  /** null while the plan has no town. */
  serves_location: z.boolean().nullable(),
  notes: z.string().nullable().optional(),
  inquiry: z.object({ sent_at: z.string(), status: z.string() }).nullable().optional(),
})
const inspirationSchema = z.object({
  id: z.string(),
  title: z.string().nullable(),
  group: z.string().nullable(),
  notes: z.string().nullable(),
  link_url: z.string().nullable(),
  supplier_category: named.nullable(),
  is_photo: z.boolean(),
  /** null for an idea in words, and for a photo that is no longer public. */
  photo: photoSchema.nullable(),
})
const personSchema = z.object({
  /** null for the owner. */
  id: z.string().nullable(),
  user: z.string().nullable(),
  name: z.string().nullable(),
  role: z.enum(['owner', ...memberRoles]),
  pending: z.boolean(),
  email: z.string().optional(),
  expired: z.boolean().optional(),
  expires_at: z.string().nullable().optional(),
})

/** How the event looks; also part of a published plan. */
const styleShape = { style: z.string().nullable(), setting: z.enum(planSettings).nullable(), colors: z.array(z.string()) }

const documentSchema = z.object({
  id: z.string(),
  name: z.string(),
  file_name: z.string(),
  category: z.enum(documentCategories),
  size_bytes: z.number(),
  task: z.string().nullable(),
  budget_item: z.string().nullable(),
  uploaded_by: z.string().nullable(),
  uploaded_at: z.string(),
  can_delete: z.boolean(),
})
const guestTotalsSchema = z.object({ rows: z.number(), seats: z.number(), attending: z.number(), maybe: z.number(), declined: z.number(), waiting: z.number(), not_invited: z.number(), attended: z.number() })
const planSchema = planSummarySchema.extend({
  description: z.string().nullable(),
  ...styleShape,
  venue_name: z.string().nullable(),
  is_budget_flexible: z.boolean(),
  tasks: z.array(taskSchema),
  milestones: z.array(milestoneSchema),
  run_sheet: z.array(runSheetSchema),
  budget: z.object({
    items: z.array(budgetItemSchema),
    planned: z.string(),
    unplanned: z.string().nullable(),
    is_overplanned: z.boolean(),
    actual: z.string().optional(),
    quoted: z.string().optional(),
    paid_total: z.string().optional(),
    to_pay: z.string().optional(),
    used_percent: z.number().nullable().optional(),
    payments: z.array(paymentSchema).optional(),
    remaining: z.string().nullable().optional(),
    is_overspent: z.boolean().optional(),
  }),
  /** In seats, except `rows`. The list itself is only for people who can edit. */
  guests: guestTotalsSchema,
  /** Only for people who can edit. */
  documents: z.array(documentSchema).optional(),
  suppliers: z.array(planSupplierSchema),
  inspirations: z.array(inspirationSchema),
  people: z.array(personSchema),
  activities: z.array(z.object({ action: z.string(), subject: z.string().nullable(), by: z.string().nullable(), at: z.string() })),
  source: z.object({ title: z.string().nullable(), creator_name: z.string().nullable(), slug: z.string().nullable() }).nullable(),
})
const guestSchema = z.object({
  id: z.string(),
  name: z.string(),
  group_name: z.string().nullable(),
  seats: z.number(),
  reply: z.enum(guestReplies),
  dietary: z.string().nullable(),
  table_name: z.string().nullable(),
  notes: z.string().nullable(),
  attended_at: z.string().nullable(),
})
const guestIndexSchema = z.object({ data: z.array(guestSchema), meta: meta.extend({ per_page: z.number(), max: z.number() }), groups: z.array(z.string()) })
/** `cover` is the first public photo in the plan. */
const planCardSchema = planSummarySchema.extend({ cover: photoSchema.nullable() })
const planIndexSchema = z.object({ data: z.array(planCardSchema), meta: meta.extend({ max: z.number(), /** Events this account runs for clients. */ clients: z.number() }) })

const publicationSchema = z.object({
  state: publicationState,
  /** Why an admin took it down; null while it is not. */
  hidden_reason: z.string().nullable(),
  slug: z.string().nullable(),
  live_version: z.number().nullable(),
  published_at: z.string().nullable(),
  review: z.object({ version: z.number(), status: z.enum(['pending', 'approved', 'rejected', 'withdrawn']), submitted_at: z.string(), reason: z.string().nullable() }).nullable(),
  copies: z.number(),
  views: z.number(),
  suspended: z.boolean(),
})

/** What a published version shows: the public page, the owner's preview and the admin's review use the same shape. */
export const planContentSchema = z.object({
  title: z.string(),
  creator_name: z.string(),
  theme: z.string().nullable(),
  ...styleShape,
  description: z.string().nullable(),
  guest_count: z.number().nullable(),
  budget_total: z.string().nullable(),
  currency: z.string(),
  cover: photoSchema.nullable(),
  tasks: z.array(z.object({ category: z.string(), title: z.string(), supplier_category: named.nullable(), days_before: z.number().nullable() })),
  milestones: z.array(z.object({ kind: z.string(), title: z.string(), days_before: z.number().nullable() })),
  run_sheet: z.array(z.object({ starts_at: z.string(), is_next_day: z.boolean(), title: z.string() })),
  budget_items: z.array(z.object({ name: z.string(), supplier_category: named.nullable(), planned_amount: z.string().nullable() })),
  suppliers: z.array(z.object({ category: named.nullable(), available: z.boolean(), supplier: supplierSchema.nullable() })),
  inspirations: z.array(z.object({ title: z.string().nullable(), group: z.string().nullable(), photo: photoSchema.nullable() })),
})
export const publishedPlanCardSchema = z.object({
  slug: z.string(),
  title: z.string(),
  theme: z.string().nullable(),
  creator_name: z.string(),
  event_type: named,
  location: named.nullable(),
  guest_count: z.number().nullable(),
  budget_total: z.string().nullable(),
  currency: z.string(),
  supplier_category_count: z.number(),
  copies: z.number(),
  is_listed: z.boolean(),
  published_at: z.string().nullable(),
  cover: photoSchema.nullable(),
})
const publishedPlanSchema = publishedPlanCardSchema.extend(planContentSchema.shape)
/** `preview_key` names exactly this version; publishing needs it. */
const previewSchema = planContentSchema.extend({ preview_key: z.string(), event_type: named, location: named.nullable() })

const recommendationsSchema = z.object({
  data: z.array(z.object({
    category: named,
    suggestions: z.array(z.object({ score: z.number(), reasons: z.array(z.string()), supplier: supplierSchema })),
    more: z.boolean(),
    sponsored: z.array(z.object({ label: z.string(), supplier: supplierSchema })),
  })),
  open_categories: z.array(named),
})
const inviteSchema = z.object({ plan: z.string(), owner_name: z.string().nullable(), role: z.enum(memberRoles), email_hint: z.string() })

export type PlanSummary = z.infer<typeof planSummarySchema>
export type PlanCard = z.infer<typeof planCardSchema>
export type Plan = z.infer<typeof planSchema>
export type PlanTask = z.infer<typeof taskSchema>
export type PlanMilestone = z.infer<typeof milestoneSchema>
export type PlanBudgetItem = z.infer<typeof budgetItemSchema>
export type PlanRunSheetItem = z.infer<typeof runSheetSchema>
export type PlanPayment = z.infer<typeof paymentSchema>
export type PlanGuest = z.infer<typeof guestSchema>
export type PlanGuestReply = (typeof guestReplies)[number]
export type PlanGuestInput = Partial<Omit<PlanGuest, 'id' | 'attended_at' | 'seats'> & { seats: number | string; attended: boolean }>
export type PlanGuestFilters = { q?: string; reply?: string; group?: string; page?: number }
export type PlanSupplier = z.infer<typeof planSupplierSchema>
export type PlanInspiration = z.infer<typeof inspirationSchema>
export type PlanPerson = z.infer<typeof personSchema>
export type PlanPublication = z.infer<typeof publicationSchema>
export type PlanPhoto = z.infer<typeof photoSchema>
export type PlanContent = z.infer<typeof planContentSchema>
export type PlanPreview = z.infer<typeof previewSchema>
export type PublishedPlan = z.infer<typeof publishedPlanSchema>
export type PublishedPlanCard = z.infer<typeof publishedPlanCardSchema>
export type PlanRecommendations = z.infer<typeof recommendationsSchema>
export type PlanInvite = z.infer<typeof inviteSchema>
export type PlanSupplierStatus = (typeof planSupplierStatuses)[number]
export type PlanList = 'tasks' | 'budget-items' | 'milestones' | 'run-sheet' | 'payments' | 'inspirations'

/** Amounts are strings with at most 2 decimals, so nothing is rounded on the way. */
export type PlanDetails = {
  title: string
  event_type: string
  theme: string | null
  style: string | null
  setting: (typeof planSettings)[number] | null
  colors: string[]
  description: string | null
  event_date: string | null
  event_time: string | null
  is_date_confirmed: boolean
  location: string | null
  guest_count: number | null
  budget_total: string | null
  venue_name: string | null
  is_budget_flexible: boolean
}
/** What a new plan starts with. `services` left out means all of them. */
export type PlanStart = { checklist: 'full' | 'services' | 'empty'; services: string[] }
export type PlanItemInput = {
  tasks: Partial<{ title: string; category: string; supplier_category: string | null; priority: (typeof taskPriorities)[number]; notes: string | null; due_date: string | null; assignee: string | null; completed: boolean }>
  'budget-items': Partial<{ name: string; supplier_category: string | null; planned_amount: string | null; quoted_amount: string | null; actual_amount: string | null; payment_status: (typeof paymentStatuses)[number]; quote_notes: string | null }>
  milestones: Partial<{ title: string; kind: (typeof milestoneKinds)[number]; notes: string | null; due_date: string | null; is_confirmed: boolean; completed: boolean }>
  'run-sheet': Partial<{ starts_at: string; ends_at: string | null; is_next_day: boolean; title: string; responsible: string | null; location: string | null; notes: string | null; status: (typeof runSheetStatuses)[number] }>
  payments: Partial<{ description: string; amount: string; paid_on: string; budget_item: string | null; notes: string | null }>
  inspirations: Partial<{ photo: string; title: string | null; group: string | null; notes: string | null; link_url: string | null; supplier_category: string | null }>
}
export type PlanDocument = z.output<typeof documentSchema>
export type PlanDocumentInput = Partial<{ name: string; category: (typeof documentCategories)[number]; task: string | null; budget_item: string | null }>
export type PublishChoices = { creator_name: string; include_budget: boolean; include_suppliers: boolean; include_inspiration: boolean; cover?: string | null }
export type CopyPlanInput = { request_key: string; title: string } & Partial<Pick<PlanDetails, 'event_date' | 'event_time' | 'location' | 'guest_count' | 'budget_total'>>
export type PublishedPlanFilters = { q?: string; event_type?: string; location?: string; max_budget?: string; min_guests?: string; max_guests?: string; sort?: 'newest' | 'most_copied'; page?: number }

export const eventPlanKeys = {
  mine: ['me', 'event-plans'] as const,
  list: (page: number, clients = false) => ['me', 'event-plans', 'list', page, clients] as const,
  plan: (id: string) => ['me', 'event-plans', 'plan', id] as const,
  publication: (id: string) => ['me', 'event-plans', 'plan', id, 'publication'] as const,
  /** Under the plan's key, so a changed plan also gets fresh suggestions. */
  recommendations: (id: string, category?: string, page = 1) => ['me', 'event-plans', 'plan', id, 'recommendations', category ?? '', page] as const,
  guests: (id: string, filters?: PlanGuestFilters) => ['me', 'event-plans', 'plan', id, 'guests', ...(filters ? [filters] : [])] as const,
  published: (filters: PublishedPlanFilters) => ['event-plans', filters] as const,
  publishedPlan: (slug: string) => ['event-plans', 'one', slug] as const,
  invite: (token: string) => ['event-plan-invite', token] as const,
}

const wrapped = <T extends z.ZodType>(schema: T) => z.object({ data: schema })
const nothing = z.unknown()

async function call<T extends z.ZodType>(schema: T, method: 'get' | 'post' | 'patch' | 'put' | 'delete', url: string, data?: unknown, params?: unknown, timeout?: number): Promise<z.output<T>> {
  try {
    if (method !== 'get') await ensureCsrfCookie()
    return schema.parse((await api.request({ method, url, data, params, timeout })).data)
  } catch (error) {
    throw toApiError(error)
  }
}
const plan = async (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, data?: unknown, timeout?: number): Promise<Plan> => (await call(wrapped(planSchema), method, `/me/event-plans${path}`, data, undefined, timeout)).data
const at = (...parts: string[]) => parts.map(part => `/${encodeURIComponent(part)}`).join('')

export const listMyPlans = (page = 1, clients = false) => call(planIndexSchema, 'get', '/me/event-plans', undefined, { page, ...(clients ? { clients: 1 } : {}) })
export const getPlan = (id: string) => plan('get', at(id))
/** The same request_key always answers with the same plan, so a retry never makes a second one. */
export const createPlan = (input: { request_key: string; title: string; event_type: string } & Partial<PlanDetails & PlanStart>) => plan('post', '', input)
export const updatePlan = (id: string, input: Partial<PlanDetails>) => plan('patch', at(id), input)
export const deletePlan = async (id: string): Promise<void> => { await call(nothing, 'delete', `/me/event-plans${at(id)}`) }

export const addPlanItem = <L extends PlanList>(id: string, list: L, input: PlanItemInput[L]) => plan('post', at(id, list), input)
export const updatePlanItem = <L extends PlanList>(id: string, list: L, item: string, input: PlanItemInput[L]) => plan('patch', at(id, list, item), input)
export const removePlanItem = (id: string, list: PlanList, item: string) => plan('delete', at(id, list, item))
/** `ids`: every item of the list, in the new order. */
export const reorderPlanItems = (id: string, list: PlanList, ids: string[]) => plan('put', at(id, list, 'order'), { ids })

const given = (filters: object) => Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''))
export const listPlanGuests = (id: string, filters: PlanGuestFilters) => call(guestIndexSchema, 'get', `/me/event-plans${at(id)}/guests`, undefined, given(filters))
// Every change to the list answers with the new totals, which belong to the plan.
const withTotals = z.object({ totals: guestTotalsSchema })
export const addPlanGuest = async (id: string, input: PlanGuestInput) => (await call(withTotals, 'post', `/me/event-plans${at(id)}/guests`, input)).totals
export const updatePlanGuest = (id: string, guest: string, input: PlanGuestInput) => call(withTotals.extend({ data: guestSchema }), 'patch', `/me/event-plans${at(id, 'guests', guest)}`, input)
export const removePlanGuest = async (id: string, guest: string) => (await call(withTotals, 'delete', `/me/event-plans${at(id, 'guests', guest)}`)).totals
export const clearPlanGuests = async (id: string) => (await call(withTotals, 'delete', `/me/event-plans${at(id)}/guests`)).totals
export const importPlanGuests = (id: string, file: File) => {
  const body = new FormData()
  body.append('file', file)
  return call(withTotals.extend({ data: z.object({ added: z.number(), skipped: z.number() }) }), 'post', `/me/event-plans${at(id)}/guests/import`, body, undefined, UPLOAD_TIMEOUT)
}

export const addPlanDocument = (id: string, file: File, input: PlanDocumentInput) => {
  const body = new FormData()
  body.append('file', file)
  for (const [name, value] of Object.entries(input)) if (value) body.append(name, value)
  return plan('post', at(id, 'documents'), body, UPLOAD_TIMEOUT)
}
export const updatePlanDocument = (id: string, document: string, input: PlanDocumentInput) => plan('patch', at(id, 'documents', document), input)
export const removePlanDocument = (id: string, document: string) => plan('delete', at(id, 'documents', document))
/** Saves the file on the person's device. It has no public address, so it is fetched with their session. */
export async function downloadPlanDocument(id: string, document: PlanDocument): Promise<void> {
  try {
    const response = await api.get(`/me/event-plans${at(id, 'documents', document.id)}`, { responseType: 'blob' })
    const url = URL.createObjectURL(response.data as Blob)
    const link = window.document.createElement('a')
    link.href = url
    link.download = document.file_name
    link.click()
    URL.revokeObjectURL(url)
  } catch (error) {
    throw toApiError(error)
  }
}

export const addPlanSupplier = (id: string, input: { supplier: string; category?: string; replaces?: string }) => plan('post', at(id, 'suppliers'), input)
export const updatePlanSupplier = (id: string, row: string, input: { status?: PlanSupplierStatus; notes?: string | null }) => plan('patch', at(id, 'suppliers', row), input)
export const removePlanSupplier = (id: string, row: string) => plan('delete', at(id, 'suppliers', row))
export const getPlanRecommendations = (id: string, category?: string, page = 1) =>
  call(recommendationsSchema, 'get', `/me/event-plans${at(id)}/recommendations`, undefined, category ? { category, page } : {})

/** The link is in this answer only; it cannot be shown again. */
export const invitePlanMember = (id: string, input: { email: string; role: PlanMemberRole }) =>
  call(z.object({ data: planSchema, invite_url: z.string() }), 'post', `/me/event-plans${at(id)}/invites`, input)
export const updatePlanMember = (id: string, member: string, role: PlanMemberRole) => plan('patch', at(id, 'members', member), { role })
export const removePlanMember = (id: string, member: string) => plan('delete', at(id, 'members', member))
export const leavePlan = async (id: string): Promise<void> => { await call(nothing, 'post', `/me/event-plans${at(id)}/leave`) }

const publication = async (method: 'get' | 'post' | 'delete', id: string, data?: unknown): Promise<PlanPublication> => (await call(wrapped(publicationSchema), method, `/me/event-plans${at(id)}/publication`, data)).data
export const getPlanPublication = (id: string) => publication('get', id)
export const previewPlan = async (id: string, choices: PublishChoices): Promise<PlanPreview> => (await call(wrapped(previewSchema), 'post', `/me/event-plans${at(id)}/publication/preview`, choices)).data
export const publishPlan = (id: string, input: PublishChoices & { visibility: 'unlisted' | 'public'; consent: true; preview_key: string }) => publication('post', id, input)
export const unpublishPlan = (id: string) => publication('delete', id)

export const getPlanInvite = async (token: string): Promise<PlanInvite> => (await call(wrapped(inviteSchema), 'get', `/event-plan-invites${at(token)}`)).data
/** @returns the id of the plan that was joined */
export const acceptPlanInvite = async (token: string): Promise<string> => (await call(wrapped(z.object({ plan: z.string() })), 'post', `/event-plan-invites${at(token)}/accept`)).data.plan

export const listPublishedPlans = (filters: PublishedPlanFilters) =>
  call(z.object({ data: z.array(publishedPlanCardSchema), meta: meta.extend({ per_page: z.number() }) }), 'get', '/event-plans', undefined, given(filters))
export const getPublishedPlan = async (slug: string): Promise<PublishedPlan> => (await call(wrapped(publishedPlanSchema), 'get', `/event-plans${at(slug)}`)).data
export const recordPlanView = async (slug: string): Promise<void> => { await call(nothing, 'post', `/event-plans${at(slug)}/views`) }
export const copyPublishedPlan = async (slug: string, input: CopyPlanInput): Promise<Plan> => (await call(wrapped(planSchema), 'post', `/event-plans${at(slug)}/copy`, input)).data
