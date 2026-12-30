import { peso as formatPeso } from '@/lib/format/price'
import { z } from 'zod'
import { api, API_BASE, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Admin\{Plan,Payment,Subscription,FeaturedPlacement}Controller (WP-4.1, 4.2, 4.4). */
const money = z.union([z.string(), z.number()]).transform(String)
const planRef = z.object({ code: z.string(), name: z.string() })

const planSchema = z.object({
  code: z.string(), name: z.string(), description: z.string().nullable(),
  price_monthly: money, price_annual: money.nullable(),
  is_default: z.boolean(), is_active: z.boolean(), is_public: z.boolean(), sort_order: z.number(),
  current_subscribers: z.number(),
  // An empty PHP map arrives as [].
  limits: z.union([z.record(z.string(), z.string()), z.array(z.never()).transform((): Record<string, string> => ({}))]),
})
const featureSchema = z.object({ key: z.string(), name: z.string(), type: z.enum(['integer', 'boolean', 'enum']), allowed_values: z.array(z.string()).nullable() })
const catalogueSchema = z.object({
  data: z.object({
    plans: z.array(planSchema),
    features: z.array(featureSchema),
    settings: z.object({ payment_instructions: z.string().nullable(), /** Changes with the QR picture (WP-4.10). */ payment_qr: z.string().nullish(), subscription_grace_days: z.number(), featured_week_price: money, featured_week_min_businesses: z.number() }),
  }),
})

const nameSlug = z.object({ name: z.string(), slug: z.string() })
const weekState = z.enum(['waiting', 'rebook', 'booked', 'running', 'ended', 'closed'])
const paymentSchema = z.object({
  // A payment is for a plan or for a featured week (WP-4.9); the other one is null.
  id: z.string(), plan: planRef.nullable(), billing_interval: z.enum(['monthly', 'annual']).nullable(),
  week: z.object({ category: nameSlug, location: nameSlug, starts_on: z.string(), ends_on: z.string(), state: weekState, refund_requested: z.boolean(), suggested_refund: money }).nullable(), amount: money,
  status: z.enum(['pending', 'confirmed', 'failed', 'refunded', 'partially_refunded', 'void']),
  method: z.enum(['gcash_manual', 'bank_transfer_manual']), payer_reference: z.string().nullable(), has_receipt: z.boolean().optional(),
  period_start: z.string().nullable(), period_end: z.string().nullable(),
  reject_reason: z.string().nullable(), refunded_amount: money.nullable(), refund_reason: z.string().nullable(),
  created_at: z.string(), confirmed_at: z.string().nullable(),
  supplier: z.object({ name: z.string(), slug: z.string(), id: z.string() }),
  notes: z.string().nullable().optional(),
  // Only in the list: other payments with the same method and reference, a possible double claim.
  same_reference: z.array(z.object({ supplier: z.string(), status: z.enum(['pending', 'confirmed', 'refunded', 'partially_refunded']), created_at: z.string() })).default([]),
  /** When the plan ends if a full refund takes the time back; null when it cannot. */
  take_back_ends_at: z.string().nullable(),
})
const incomeSchema = z.object({ month: z.string(), paid: money, refunded: money, total: money, featured: money })
const subscriptionSchema = z.object({
  id: z.string(), plan: planRef, status: z.enum(['pending_payment', 'active', 'past_due', 'cancelled', 'expired']),
  billing_interval: z.enum(['monthly', 'annual']), price_amount: money.nullable(),
  current_period_start: z.string().nullable(), current_period_end: z.string().nullable(), grace_ends_at: z.string().nullable(),
  cancel_at_period_end: z.boolean(), granted: z.boolean(), trial: z.boolean().optional(), ended_at: z.string().nullable().default(null),
  supplier: z.object({ name: z.string(), slug: z.string(), id: z.string() }).optional(),
})
const placementSchema = z.object({
  id: z.string(), supplier: z.object({ name: z.string(), slug: z.string() }),
  category: z.object({ name: z.string(), slug: z.string() }).nullable(), location: z.object({ name: z.string(), slug: z.string() }).nullable(),
  starts_at: z.string(), ends_at: z.string(), label: z.enum(['Featured', 'Sponsored']),
  payment_reference: z.string().nullable(),
  /** Where a week bought by the supplier stands; null for a place given by an admin. */
  week: weekState.nullable(),
  // Only in the list: false when the public list leaves the business out, whatever the dates.
  showing: z.boolean().optional(),
})
const meta = z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() })

export type PlanCatalogue = z.infer<typeof catalogueSchema>['data']
export type AdminPlan = z.infer<typeof planSchema>
export type PlanFeature = z.infer<typeof featureSchema>
export type AdminPayment = z.infer<typeof paymentSchema>
export type AdminSubscription = z.infer<typeof subscriptionSchema>
export type FeaturedPlacement = z.infer<typeof placementSchema>
export type PaymentFilter = 'pending' | 'confirmed' | 'failed' | 'refunded' | 'refund_asked' | 'all'
export type PlanInput = Partial<{ name: string; description: string | null; price_monthly: string; price_annual: string | null; is_public: boolean; is_active: boolean; limits: Record<string, string> }>

export const adminPlansKey = ['admin', 'plans'] as const
export const adminPaymentsKey = ['admin', 'payments'] as const
export const adminSubscriptionsKey = ['admin', 'subscriptions'] as const
export const adminFeaturedKey = ['admin', 'featured'] as const

async function send<T>(request: Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse((await request).data)
  } catch (error) {
    throw toApiError(error)
  }
}
const one = <T>(schema: z.ZodType<T>) => z.object({ data: schema }).transform((body) => body.data)
const id = encodeURIComponent

export const getPlans = () => send(api.get('/admin/plans'), catalogueSchema).then((body) => body.data)
export const updatePlan = (code: string, input: PlanInput) => send(api.patch(`/admin/plans/${id(code)}`, input), catalogueSchema).then((body) => body.data)
export const updateBillingSettings = (input: { payment_instructions?: string; subscription_grace_days?: number; featured_week_price?: string; featured_week_min_businesses?: number }) =>
  send(api.patch('/admin/billing-settings', input), catalogueSchema).then((body) => body.data)

const QR = '/admin/billing-settings/payment-qr'
export const adminPaymentQrUrl = (version: string) => `${API_BASE}${QR}?v=${version}`
export function savePaymentQr(image: File) {
  const form = new FormData()
  form.append('image', image)
  return send(api.post(QR, form, { timeout: UPLOAD_TIMEOUT }), catalogueSchema).then((body) => body.data)
}
export const removePaymentQr = () => send(api.delete(QR), catalogueSchema).then((body) => body.data)

export const adminReceiptUrl = (paymentId: string) => `${API_BASE}/admin/payments/${id(paymentId)}/receipt`
export const listPayments = (status: PaymentFilter, q = '', page = 1) => send(api.get('/admin/payments', { params: { status, q: q || undefined, page } }), z.object({ data: z.array(paymentSchema), meta }))
/** `reference`: from the receipt, when the supplier typed none. `checked`: the admin saw that it was used before. */
export const confirmPayment = (paymentId: string, note: string, reference?: string, checked = false) =>
  send(api.post(`/admin/payments/${id(paymentId)}/confirm`, { note: note || null, ...(reference && { payer_reference: reference, reference_checked: checked }) }), one(paymentSchema))
export const rejectPayment = (paymentId: string, reason: string) => send(api.post(`/admin/payments/${id(paymentId)}/reject`, { reason }), one(paymentSchema))
/** `idempotency_key` comes from the open refund dialog, so a retry after a lost response is recorded once. */
export const refundPayment = (paymentId: string, input: { amount: string; reason: string; idempotency_key: string; take_back: boolean }) =>
  send(api.post(`/admin/payments/${id(paymentId)}/refund`, input), one(paymentSchema))

/** Under the payments key, so confirming and refunding refresh it. */
export const adminIncomeKey = [...adminPaymentsKey, 'summary'] as const
export const getPaymentSummary = () => send(api.get('/admin/payments/summary'), one(z.array(incomeSchema)))

export type SubscriptionFilter = 'current' | 'all'
export const listSubscriptions = (status: SubscriptionFilter, q = '', page = 1) =>
  send(api.get('/admin/subscriptions', { params: { q: q || undefined, status, page } }), z.object({ data: z.array(subscriptionSchema), meta }))
export const extendSubscription = (subscriptionId: string, days: number, reason: string) =>
  send(api.post(`/admin/subscriptions/${id(subscriptionId)}/extend`, { days, reason }), one(subscriptionSchema))
export const changeSubscription = (subscriptionId: string, planCode: string, reason: string) =>
  send(api.post(`/admin/subscriptions/${id(subscriptionId)}/change`, { plan_code: planCode, reason }), one(subscriptionSchema))
export const endSubscription = (subscriptionId: string, reason: string) => send(api.post(`/admin/subscriptions/${id(subscriptionId)}/end`, { reason }), one(subscriptionSchema))
export const grantSubscription = (input: { supplier: string; plan_code: string; days: number; reason: string }) =>
  send(api.post('/admin/subscriptions/grant', input), one(subscriptionSchema))

export const listFeatured = () => send(api.get('/admin/featured'), z.object({ data: z.array(placementSchema) })).then((body) => body.data)
export const createFeatured = (input: { supplier: string; category: string | null; location: string | null; starts_at: string; ends_at: string; label: FeaturedPlacement['label']; reason: string; no_payment: boolean; payment_reference: string | null }) =>
  send(api.post('/admin/featured', input), one(placementSchema))
export const endFeatured = (placementId: string, reason: string) => send(api.post(`/admin/featured/${id(placementId)}/end`, { reason }), one(placementSchema))

/** "₱1,234" or "₱1,234.50": centavos only when present (lib/format/price). */
export const peso = (value: string | null) => (value === null ? '—' : formatPeso(value) ?? '—')
export const METHOD_LABEL: Record<AdminPayment['method'], string> = { gcash_manual: 'GCash', bank_transfer_manual: 'Bank transfer' }
