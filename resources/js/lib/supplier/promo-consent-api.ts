import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

/** Mirrors App\Http\Controllers\Api\Supplier\PromoConsentController (WP-9.19). */
const consentSchema = z.object({ agreed: z.boolean(), agreed_at: z.string().nullable(), can_change: z.boolean(), text: z.string().nullable() })
export type PromoConsent = z.infer<typeof consentSchema>
export const promoConsentKey = (businessId: string) => ['supplier', businessId, 'promo-consent'] as const
const url = (businessId: string) => `/supplier/businesses/${encodeURIComponent(businessId)}/promo-consent`

export async function getPromoConsent(businessId: string): Promise<PromoConsent> {
  try {
    return z.object({ data: consentSchema }).parse((await api.get(url(businessId))).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function setPromoConsent(businessId: string, agree: boolean): Promise<PromoConsent> {
  try {
    return z.object({ data: consentSchema }).parse((await api.put(url(businessId), { agree })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}
