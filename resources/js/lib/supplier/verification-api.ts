import { z } from 'zod'
import { api, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'

const evidenceSchema = z.object({
  id: z.string(),
  type: z.string(),
  url: z.string().nullable(),
  note: z.string().nullable(),
  file_name: z.string().nullable(),
  mime_type: z.string().nullable(),
  size_bytes: z.number().nullable(),
  download_url: z.string().nullable(),
})

const verificationRecordSchema = z.object({
  id: z.string(),
  status: z.string(),
  supplier_note: z.string().nullable(),
  decision_reason: z.string().nullable(),
  submitted_at: z.string().nullable(),
  reviewed_at: z.string().nullable(),
  evidence: z.array(evidenceSchema),
})

const verificationSchema = z.object({
  status: z.string(),
  latest: verificationRecordSchema.nullable(),
})

export type VerificationEvidence = z.infer<typeof evidenceSchema>
export type VerificationRecord = z.infer<typeof verificationRecordSchema>
export type SupplierVerification = z.infer<typeof verificationSchema>

export const supplierVerificationKey = (businessId: string) => ['supplier', 'business', businessId, 'verification'] as const

export async function getSupplierVerification(businessId: string): Promise<SupplierVerification> {
  try {
    return z.object({ data: verificationSchema }).parse((await api.get('/supplier/businesses/' + encodeURIComponent(businessId) + '/verification')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export type EvidenceInput = {
  type: 'business_document' | 'business_page' | 'portfolio' | 'other'
  file?: File | null
  url?: string
  note?: string
}

export async function submitSupplierVerification(businessId: string, note: string, evidence: EvidenceInput[]) {
  const form = new FormData()
  if (note.trim()) form.append('supplier_note', note.trim())
  evidence.forEach((item, index) => {
    form.append('evidence[' + index + '][type]', item.type)
    if (item.file) form.append('evidence[' + index + '][file]', item.file)
    if (item.url?.trim()) form.append('evidence[' + index + '][url]', item.url.trim())
    if (item.note?.trim()) form.append('evidence[' + index + '][note]', item.note.trim())
  })
  try {
    return z.object({ data: verificationRecordSchema }).parse((await api.post(
      '/supplier/businesses/' + encodeURIComponent(businessId) + '/verification', form,
      // Up to 50 MB on a slow phone connection.
      { timeout: UPLOAD_TIMEOUT },
    )).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function submitBusinessForReview(businessId: string) {
  try {
    return z.object({ data: z.object({ id: z.string(), status: z.string(), submitted_at: z.string().nullable() }) })
      .parse((await api.post('/supplier/businesses/' + encodeURIComponent(businessId) + '/submit-for-review')).data).data
  } catch (error) {
    throw toApiError(error)
  }
}
