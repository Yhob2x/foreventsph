import { peso } from '@/lib/format/price'
import { z } from 'zod'
import { api, API_BASE, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'

// Laravel decimal casts arrive as strings ("199.00").
const money = z.union([z.string(), z.number()])
const planRef = z.object({ code: z.string(), name: z.string() })

const subscriptionSchema = z.object({
  id: z.string(),
  plan: planRef,
  status: z.string(),
  billing_interval: z.string(),
  price_amount: money,
  current_period_start: z.string().nullable(),
  current_period_end: z.string().nullable(),
  grace_ends_at: z.string().nullable(),
  cancel_at_period_end: z.boolean(),
  granted: z.boolean(),
  /** The free trial (WP-4.8): it ends by itself, without grace days. */
  trial: z.boolean().optional(),
})

const nameSlug = z.object({ name: z.string(), slug: z.string() })

/** A featured week the business bought (WP-4.9). `rebook`: it did not run, so another week or a refund. */
export const weekSchema = z.object({
  id: z.string(),
  payment_id: z.string(),
  category: nameSlug,
  location: nameSlug,
  starts_on: z.string(),
  ends_on: z.string(),
  state: z.enum(['waiting', 'rebook', 'booked', 'running', 'ended', 'closed']),
  profile_views: z.number(),
  refund_requested: z.boolean(),
  /** Not checked yet, so the owner can still withdraw it. */
  payment_pending: z.boolean(),
})

export const paymentSchema = z.object({
  id: z.string(),
  /** Null for a featured week, which has `week` instead. */
  plan: planRef.nullable(),
  billing_interval: z.string().nullable(),
  week: weekSchema.nullish(),
  amount: money,
  status: z.string(),
  method: z.string(),
  payer_reference: z.string().nullable(),
  /** A receipt this person may open (WP-4.10). */
  has_receipt: z.boolean().optional(),
  period_start: z.string().nullable(),
  period_end: z.string().nullable(),
  reject_reason: z.string().nullable(),
  refunded_amount: money.nullable(),
  refund_reason: z.string().nullable(),
  created_at: z.string(),
  confirmed_at: z.string().nullable(),
})

const offerSchema = z.object({
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  price_monthly: money,
  price_annual: money.nullable(),
  is_default: z.boolean(),
  is_current: z.boolean(),
  /** Whether it can be paid for now; the current plan is listed even when it cannot. */
  offered: z.boolean(),
  limits: z.object({
    // Left out when the plan has no value for it; null means unlimited.
    portfolio_photos: z.number().nullable().optional(),
    catalog_photos: z.number().nullable().optional(),
    team_members: z.number().nullable().optional(),
    service_areas: z.number().nullable().optional(),
    analytics_level: z.string(),
    featured_eligible: z.boolean(),
    premium_templates: z.boolean().optional(),
    leads_matching: z.boolean().optional(),
    saved_replies: z.boolean().optional(),
    quotations: z.boolean().optional(),
  }),
})

const billingSchema = z.object({
  current: subscriptionSchema.nullable(),
  current_plan: planRef,
  pending_payment: paymentSchema.nullable(),
  /** The paid period is over and the plan stays on until the waiting payment is checked. */
  plan_held: z.boolean(),
  plans: z.array(offerSchema),
  payment_instructions: z.string().nullable(),
  /** Changes with the QR picture; null without one (WP-4.10). */
  payment_qr: z.string().nullish(),
  payments: z.array(paymentSchema),
  can_manage: z.boolean(),
  /** The free trial this owner can start now, or null. */
  trial_offer: z.object({ plan: z.string(), days: z.number() }).nullish(),
  /** The "Introducing Pro" window may open by itself: once per business. */
  pro_window: z.boolean().optional(),
})

export type Billing = z.infer<typeof billingSchema>
export type PlanOffer = z.infer<typeof offerSchema>
export type Payment = z.infer<typeof paymentSchema>
export type Subscription = z.infer<typeof subscriptionSchema>

export type CheckoutBody = {
  plan_code: string
  billing_interval: 'monthly' | 'annual'
  receipt: File
  payer_reference: string
  idempotency_key: string
}

export const billingKey = (businessId: string) => ['supplier', 'businesses', businessId, 'billing'] as const

/** Dashboard periods per analytics level; mirrors StatsController::DAYS (the server still decides). */
export const STATS_DAYS: Record<string, number[]> = { basic: [30], standard: [30, 90], advanced: [30, 90, 365] }

const base = (businessId: string) => `/supplier/businesses/${encodeURIComponent(businessId)}/billing`

export async function call<T>(request: Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return z.object({ data: schema }).parse((await request).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const fetchBilling = (businessId: string) => call(api.get(base(businessId)), billingSchema)
export const PAYMENT_PICTURE_ACCEPT = 'image/jpeg,image/png,image/webp'
/** Every payment goes to the GCash account of the QR code, also from Maya or a bank. An empty reference is left out by the server. */
export function paymentForm(fields: Record<string, string | File>): FormData {
  const form = new FormData()
  for (const [name, value] of Object.entries({ ...fields, method: 'gcash_manual' })) form.append(name, value)
  return form
}
export const paymentQrUrl = (businessId: string, billing: Pick<Billing, 'payment_qr'>) => (billing.payment_qr ? `${API_BASE}${base(businessId)}/payment-qr?v=${billing.payment_qr}` : null)
export const receiptUrl = (businessId: string, paymentId: string) => `${API_BASE}${base(businessId)}/payments/${encodeURIComponent(paymentId)}/receipt`
export const checkout = (businessId: string, body: CheckoutBody) => call(api.post(`${base(businessId)}/checkout`, paymentForm(body), { timeout: UPLOAD_TIMEOUT }), paymentSchema)
export const withdrawPayment = (businessId: string, paymentId: string) =>
  call(api.post(`${base(businessId)}/payments/${encodeURIComponent(paymentId)}/withdraw`), paymentSchema)
export const cancelPlan = (businessId: string) => call(api.post(`${base(businessId)}/cancel`), subscriptionSchema)
export const startTrial = (businessId: string) => call(api.post(`${base(businessId)}/trial`), subscriptionSchema)
/** The window about the paid plan opened by itself; the server remembers it, so it never does so again. */
export async function markProWindow(businessId: string) {
  try { await api.post(`${base(businessId)}/pro-window`) } catch (error) { throw toApiError(error) }
}
export const resumePlan = (businessId: string) => call(api.post(`${base(businessId)}/resume`), subscriptionSchema)

/** "₱199", or "₱199.50" when there are centavos (lib/format/price). */
export const pesoExact = (value: string | number) => peso(value) ?? '₱0'

/** What paying by the year saves against 12 monthly payments, or null when a year costs no less. */
export function annualOffer(plan: PlanOffer) {
  const monthly = Number(plan.price_monthly)
  const annual = Number(plan.price_annual)
  const saving = 12 * monthly - annual
  if (!annual || saving <= 0) return null
  const months = saving / monthly
  return {
    price: pesoExact(annual),
    twelveMonths: pesoExact(12 * monthly),
    // "2 months free" only when it is exactly that.
    saving: Number.isInteger(months) ? `${months} ${months === 1 ? 'month' : 'months'} free` : `save ${pesoExact(saving)}`,
    // Rounded up, so it never says less than the real cost.
    perDay: pesoExact(Math.ceil(annual / 365)),
  }
}

/** Whether to mention other plans: only while payments are open and there is another plan to buy. */
export const plansOpen = (billing: Billing | undefined) =>
  !!billing?.payment_instructions && billing.plans.some((plan) => !plan.is_default && !plan.is_current)

/** A Manila calendar date from an ISO timestamp or a plain "YYYY-MM-DD". */
export { formatDate as manilaDate } from '@/lib/admin/format'

const HISTORY: Record<string, string> = { basic: '30 days', standard: '90 days', advanced: '1 year' }

/** What a feature is good for: the headings on the Plan page. */
export const PLAN_GROUPS = { look_professional: 'Look professional', save_time: 'Save time', know_what_works: 'Know what works', other: 'More' } as const

/** value: text for an amount, true or false for a feature that is included or not. */
export type PlanRow = { group: keyof typeof PLAN_GROUPS; label: string; value: string | boolean }

/** A missing limit is left out; null means unlimited. */
const limitRow = (group: PlanRow['group'], label: string, value: number | null | undefined): PlanRow[] => (value === undefined ? [] : [{ group, label, value: String(value ?? 'Unlimited') }])
/** A feature this answer says nothing about is left out. */
const featureRow = (group: PlanRow['group'], label: string, value: boolean | undefined): PlanRow[] => (value === undefined ? [] : [{ group, label, value }])

/**
 * What a plan gives and does not give: only differences the server enforces (StatsController decides the analytics rows).
 * The team size is left out: suppliers have no Team page (owner 2026-12-25). Service areas too: one province already
 * covers all its towns. The order is the order of selling: what a supplier sees working at once comes first.
 */
export function planRows(limits: PlanOffer['limits']): PlanRow[] {
  return [
    ...featureRow('look_professional', 'Quotations with your logo', limits.quotations),
    ...featureRow('save_time', 'Saved replies', limits.saved_replies),
    { group: 'look_professional', label: 'All premium templates in Promo Studio', value: limits.premium_templates ?? false },
    ...limitRow('look_professional', 'Portfolio photos', limits.portfolio_photos),
    ...limitRow('look_professional', 'Photos in albums linked to a service', limits.catalog_photos),
    { group: 'know_what_works', label: 'Dashboard history', value: HISTORY[limits.analytics_level] ?? HISTORY.basic },
    { group: 'know_what_works', label: 'Top work and inquiries per package', value: limits.analytics_level !== 'basic' },
    { group: 'know_what_works', label: 'Download daily numbers (CSV)', value: limits.analytics_level === 'advanced' },
    // The plan only makes it possible; the place itself is its own purchase (BR-252, BR-256).
    { group: 'other', label: 'Can buy featured weeks (paid separately)', value: limits.featured_eligible },
    ...featureRow('other', 'Customer requests matched to you (leads)', limits.leads_matching),
  ]
}

export const planRowText = ({ label, value }: PlanRow) => (typeof value === 'string' ? `${label}: ${value}` : label)

/** Only what the plan includes, one line each. */
export const planFeatures = (limits: PlanOffer['limits']): string[] => planRows(limits).filter((row) => row.value !== false).map(planRowText)

/** Features of `offer` that differ from `current` (for the dashboard band). */
export function planDifferences(offer: PlanOffer, current: PlanOffer | undefined): string[] {
  const now = current ? planFeatures(current.limits) : []
  return planFeatures(offer.limits).filter((line) => !now.includes(line))
}

export const METHOD_LABEL: Record<string, string> = { gcash_manual: 'GCash', bank_transfer_manual: 'Bank transfer' }
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pending: 'Waiting for confirmation',
  confirmed: 'Confirmed',
  failed: 'Not accepted',
  refunded: 'Refunded',
  partially_refunded: 'Partly refunded',
  void: 'Withdrawn',
}
