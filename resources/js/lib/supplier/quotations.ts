import { z } from 'zod'
import { api, toApiError } from '@/lib/api'
import { picture } from '@/lib/supplier/promo-api'

const amount = z.union([z.string(), z.number()]).transform(String)
const text = z.string().nullable()
const detailsSchema = z.object({ customer_name: text, event_name: text, event_date: text, event_time: z.string().nullish(), inclusions: text, note: text, valid_until: text })
const quotationSchema = detailsSchema.extend({
  id: z.string(),
  lines: z.array(z.object({ description: z.string(), quantity: amount, unit_price: amount })),
  total_amount: amount,
  updated_at: text,
})
const startSchema = detailsSchema.extend({
  // No price where the package has none.
  lines: z.array(z.object({ description: z.string(), quantity: amount, unit_price: amount.nullable() })),
  inquiry: text,
  proposal: text,
})
const meta = z.object({ can_use: z.boolean() })

export type Quotation = z.infer<typeof quotationSchema>
export type QuotationLine = Quotation['lines'][number]
export type QuotationInput = z.infer<typeof detailsSchema> & { lines: QuotationLine[]; /** Where it was made from. */ inquiry?: string | null; proposal?: string | null }
export type QuotationSource = { inquiry?: string; proposal?: string; package?: string }

/** As many as an offer (QuotationRequest::MAX_LINES). */
export const MAX_LINES = 30

export const quotationsKey = (business: string) => ['supplier', 'businesses', business, 'quotations'] as const
const base = (business: string) => `/supplier/businesses/${encodeURIComponent(business)}/quotations`
const one = (business: string, id: string) => `${base(business)}/${encodeURIComponent(id)}`
const DRAWING = { responseType: 'blob', timeout: 60_000 } as const

async function call<T>(run: () => Promise<T>): Promise<T> {
  try { return await run() } catch (error) { throw toApiError(error) }
}

export const getQuotations = (business: string) =>
  call(async () => z.object({ data: z.array(quotationSchema), meta }).parse((await api.get(base(business))).data))

/** Starting values; nothing is saved. */
export const startQuotation = (business: string, from: QuotationSource) => call(async () => {
  const { data, meta: { can_use } } = z.object({ data: startSchema, meta }).parse((await api.get(`${base(business)}/start`, { params: from })).data)
  const input: QuotationInput = { ...data, lines: data.lines.map((line) => ({ ...line, unit_price: line.unit_price ?? '' })) }
  return { input, can_use }
})

export const saveQuotation = (business: string, id: string | null, input: QuotationInput) =>
  call(async () => z.object({ data: quotationSchema }).parse((await (id ? api.patch(one(business, id), input) : api.post(base(business), input))).data).data)
export const deleteQuotation = (business: string, id: string) => call(async () => { await api.delete(one(business, id)) })

export const previewQuotation = (business: string, input: QuotationInput) => picture(() => api.post(`${base(business)}/preview`, input, DRAWING))
export const exportQuotation = (business: string, id: string) => picture(() => api.post(`${one(business, id)}/export`, {}, DRAWING))
/** Address for an <img>; it changes with every save. */
export const quotationPreviewUrl = (business: string, quotation: Quotation) => `/api/v1${one(business, quotation.id)}/preview?v=${encodeURIComponent(quotation.updated_at ?? '')}`

/** For the next customer: the same work and prices, nothing about this customer or event. The note may name them, so it goes too. */
export const copyForNext = ({ lines, inclusions }: Quotation): QuotationInput =>
  ({ customer_name: null, event_name: null, event_date: null, event_time: null, valid_until: null, note: null, lines, inclusions })
