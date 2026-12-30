import { z } from 'zod'
import { api, UPLOAD_TIMEOUT } from '@/lib/api'
import { billingKey, call, paymentForm, paymentSchema, weekSchema } from '@/lib/supplier/billing'

/** Mirrors App\Http\Controllers\Api\Supplier\FeaturedWeekController (WP-4.9). */
const choice = z.object({ name: z.string(), slug: z.string() })
const overviewSchema = z.object({
  price: z.string(),
  min_businesses: z.number(),
  /** Payments are open. */
  open: z.boolean(),
  on_plan: z.boolean(),
  public: z.boolean(),
  categories: z.array(choice),
  towns: z.array(choice),
  weeks: z.array(weekSchema),
})
const optionsSchema = z.object({
  /** Businesses a visitor finds for this category and town. */
  listed: z.number(),
  weeks: z.array(z.object({ starts_on: z.string(), free: z.number(), reason: z.enum(['full', 'yours', 'limit']).nullable() })),
})

export type FeaturedWeek = z.infer<typeof weekSchema>
export type WeekChoice = z.infer<typeof optionsSchema>['weeks'][number]
export type FeaturedWeeksOverview = z.infer<typeof overviewSchema>
export type BookWeek = { category: string; location: string; starts_on: string; receipt: File; payer_reference: string; idempotency_key: string }

/** Under the billing key, so a payment that is sent or withdrawn loads both again. */
export const featuredWeeksKey = (businessId: string) => [...billingKey(businessId), 'featured-weeks'] as const

const base = (businessId: string) => `/supplier/businesses/${encodeURIComponent(businessId)}/featured-weeks`

export const getFeaturedWeeks = (businessId: string) => call(api.get(base(businessId)), overviewSchema)
export const getWeekChoices = (businessId: string, category: string, location: string) => call(api.get(`${base(businessId)}/options`, { params: { category, location } }), optionsSchema)
export const bookWeek = (businessId: string, body: BookWeek) => call(api.post(base(businessId), paymentForm(body), { timeout: UPLOAD_TIMEOUT }), paymentSchema)
export const moveWeek = (businessId: string, weekId: string, startsOn: string) => call(api.patch(`${base(businessId)}/${encodeURIComponent(weekId)}`, { starts_on: startsOn }), weekSchema)
export const askWeekRefund = (businessId: string, weekId: string) => call(api.post(`${base(businessId)}/${encodeURIComponent(weekId)}/refund-request`), weekSchema)
