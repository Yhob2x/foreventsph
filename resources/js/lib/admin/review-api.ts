import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const metaSchema = z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() })
const verificationItemSchema = z.object({
  id: z.string(), status: z.string(), submitted_at: z.string().nullable(), evidence_count: z.number(),
  supplier: z.object({ id: z.string(), name: z.string(), slug: z.string(), publication_status: z.string(), verification_status: z.string() }),
})
const sharedContactSchema = z.object({ id: z.string(), name: z.string(), status: z.string(), same: z.array(z.string()), same_owner: z.boolean() })
export type SharedContact = z.infer<typeof sharedContactSchema>
const verificationDetailSchema = z.object({
  id: z.string(), status: z.string(), supplier_note: z.string().nullable(), decision_reason: z.string().nullable(),
  submitted_at: z.string().nullable(), reviewed_at: z.string().nullable(),
  previous_id: z.string().nullable().default(null), is_latest: z.boolean().default(true),
  shared_contacts: z.array(sharedContactSchema).default([]),
  supplier: z.object({ id: z.string().nullable(), name: z.string().nullable(), slug: z.string().nullable(), status: z.string().nullable(), facebook_url: z.string().nullable().default(null) }),
  evidence: z.array(z.object({
    id: z.string(), type: z.string(), url: z.string().nullable(), note: z.string().nullable(),
    file_name: z.string().nullable(), mime_type: z.string().nullable(), size_bytes: z.number().nullable(), download_url: z.string().nullable(),
  })),
})
const supplierItemSchema = z.object({
  id: z.string(), name: z.string(), slug: z.string(), status: z.string(), paused: z.boolean().optional(), status_reason: z.string().nullable(),
  // Published but not public: what the profile still needs, in words.
  missing_for_visibility: z.array(z.string()).default([]),
  verification_status: z.string(), completeness_score: z.number(), base_location: z.string().nullable(),
  categories: z.array(z.string()), service_count: z.number(), package_count: z.number(), portfolio_count: z.number(),
  submitted_at: z.string().nullable(), published_at: z.string().nullable(),
})
// A photo that is not public has no variants, and PHP writes that as [].
const variantsSchema = z.union([z.record(z.string(), z.object({ url: z.string().optional() })), z.array(z.never()).transform((): Record<string, { url?: string }> => ({}))])
const supplierDetailSchema = supplierItemSchema.extend({
  description: z.string().nullable(), tagline: z.string().nullable(), address_line: z.string().nullable(),
  public_email: z.string().nullable(), public_phone: z.string().nullable(), website_url: z.string().nullable(),
  facebook_url: z.string().nullable(), instagram_url: z.string().nullable(), tiktok_url: z.string().nullable(),
  logo_url: z.string().nullish(), cover_url: z.string().nullish(), service_areas: z.array(z.string()).default([]),
  members: z.array(z.object({ id: z.string(), name: z.string(), email: z.string(), role: z.string(), account_status: z.string() })).default([]),
  shared_contacts: z.array(sharedContactSchema).default([]),
  event_types: z.array(z.string()),
  services: z.array(z.object({ id: z.string().optional(), removed: z.boolean().optional(), name: z.string(), description: z.string().nullable(), is_active: z.boolean() })),
  packages: z.array(z.object({ id: z.string().optional(), removed: z.boolean().optional(), is_active: z.boolean().optional(), name: z.string(), description: z.string().nullable(), price_basis: z.string().nullish(), price_type: z.string(), price_from: z.string().nullable(), price_to: z.string().nullable() })),
  // Badges with their rule; an admin may remove the revocable ones (recognition audit R-2, D-7).
  badges: z.array(z.object({ key: z.string(), label: z.string(), description: z.string(), earned: z.boolean(), revoked: z.boolean(), revocable: z.boolean() })).default([]),
  portfolio: z.array(z.object({ id: z.string().optional(), thumb_url: z.string().nullable().optional(), video_url: z.string().nullish(), caption: z.string().nullable(), alt_text: z.string().nullable(), visibility: z.string(), moderation_status: z.string().default('approved'), type: z.string().default('image'), processing_status: z.string().nullable(), variants: variantsSchema, publicly_visible: z.boolean().default(false), curated: z.boolean().default(false) })),
})
export type VerificationQueueItem = z.infer<typeof verificationItemSchema>
export type VerificationDetail = z.infer<typeof verificationDetailSchema>
export type SupplierReviewItem = z.infer<typeof supplierItemSchema>
export type SupplierReviewDetail = z.infer<typeof supplierDetailSchema>
export type PageMeta = z.infer<typeof metaSchema>
export const adminVerificationKey = ['admin', 'verifications'] as const
export const adminSuppliersKey = ['admin', 'suppliers'] as const
/** One business in Publication review. */
export const publicationReviewUrl = (supplierId: string) => `/admin/publication-review?open=${encodeURIComponent(supplierId)}`
export const adminBestOfKey = ['admin', 'best-of'] as const
export const adminAuditLogsKey = ['admin', 'audit-logs'] as const

async function parse<T>(promise: Promise<{ data: unknown }>, schema: z.ZodType<T>): Promise<T> {
  try { return schema.parse((await promise).data) } catch (error) { throw toApiError(error) }
}
export async function listVerifications(status = 'pending', page = 1, q?: string) {
  return parse(api.get('/admin/verifications', { params: { status, page, q } }), z.object({ data: z.array(verificationItemSchema), meta: metaSchema }))
}
export async function getVerification(id: string) {
  return (await parse(api.get('/admin/verifications/' + encodeURIComponent(id)), z.object({ data: verificationDetailSchema }))).data
}
export async function decideVerification(id: string, action: 'approve' | 'request-info' | 'reject' | 'revoke', reason?: string, /** What the page showed: the server refuses to approve anything else. */ seen?: { name: string | null; facebook_url: string | null }) {
  return (await parse(api.post('/admin/verifications/' + encodeURIComponent(id) + '/' + action, { reason, ...(action === 'approve' && { seen }) }), z.object({ data: verificationDetailSchema }))).data
}
export async function deleteVerificationEvidence(id: string, evidenceId: string, reason: string) {
  try {
    await api.delete('/admin/verifications/' + encodeURIComponent(id) + '/evidence/' + evidenceId, { data: { reason } })
  } catch (error) { throw toApiError(error) }
}
export async function downloadVerificationEvidence({ url, name }: { url: string; name: string }) {
  try {
    const response = await api.get(url.replace('/api/v1', ''), { responseType: 'blob' })
    const blobUrl = URL.createObjectURL(response.data as Blob)
    const anchor = document.createElement('a')
    anchor.href = blobUrl
    anchor.download = name
    anchor.click()
    URL.revokeObjectURL(blobUrl)
  } catch (error) { throw toApiError(error) }
}
/** `status` "all": every status, drafts too. */
export async function listSuppliers(status = 'pending_review', page = 1, q?: string, filters: SupplierFilters = {}) {
  return parse(api.get('/admin/suppliers', { params: { status: status === 'all' ? undefined : status, page, q: q || undefined, ...filters } }), z.object({
    data: z.array(supplierItemSchema), meta: metaSchema, plans: z.array(z.object({ code: z.string(), name: z.string() })).optional(),
  }))
}
/** Slugs and codes; `location` is the base town and `plan` the plan that counts now. */
export type SupplierFilters = Partial<Record<'category' | 'location' | 'plan' | 'verification', string>>
/** Takes one package, service, logo or cover offline, or puts a package or service back. The reason is audited. */
export async function moderateOffering(supplierId: string, item: { kind: 'packages' | 'services' | 'logo' | 'cover'; id?: string; restore?: boolean }, reason: string) {
  const url = item.kind === 'logo' || item.kind === 'cover'
    ? `/admin/suppliers/${encodeURIComponent(supplierId)}/images/${item.kind}/remove`
    : `/admin/${item.kind}/${encodeURIComponent(item.id ?? '')}/${item.restore ? 'restore' : 'remove'}`
  try { await api.post(url, { reason }) } catch (error) { throw toApiError(error) }
}
export async function getSupplierReview(id: string) {
  return (await parse(api.get('/admin/suppliers/' + encodeURIComponent(id)), z.object({ data: supplierDetailSchema }))).data
}
export async function decideSupplier(id: string, action: 'publish' | 'unpublish' | 'reject' | 'suspend' | 'reinstate' | 'reinstate_publish', reason?: string, /** What the page showed: the server refuses to publish anything else. */ seen?: { name: string; facebook_url: string | null }) {
  return (await parse(api.post('/admin/suppliers/' + encodeURIComponent(id) + '/' + (action === 'reinstate_publish' ? 'reinstate' : action), { reason, ...(action === 'publish' && { seen }), ...(action === 'reinstate_publish' && { publish: true, seen }) }), z.object({ data: supplierItemSchema }))).data
}
/** Pick or unpick a photo for "Best of foreventsPh" (WP-2.4). Idempotent. */
export async function setCurated(photoId: string, curated: boolean) {
  const url = '/admin/portfolio/' + encodeURIComponent(photoId) + '/curate'
  return (await parse(curated ? api.post(url) : api.delete(url), z.object({ data: z.object({ id: z.string(), curated: z.boolean() }) }))).data
}
/** Removes a badge from a supplier, or gives it back (D-7). The reason is audited. */
export async function setBadgeRevoked(supplierId: string, badge: string, revoked: boolean, reason: string) {
  const url = '/admin/suppliers/' + encodeURIComponent(supplierId) + '/badges/' + encodeURIComponent(badge)
  return (await parse(api.put(url, { revoked, reason }), z.object({ data: z.object({ key: z.string(), revoked: z.boolean() }) }))).data
}
/** Takes one photo or video down, or puts it back. The reason is audited. */
export async function moderatePhoto(photoId: string, action: 'remove' | 'restore', reason: string) {
  const url = '/admin/portfolio/' + encodeURIComponent(photoId) + '/' + action
  return (await parse(api.post(url, { reason }), z.object({ data: z.object({ id: z.string(), moderation_status: z.string() }) }))).data
}
/** `from` and `to` are Manila calendar days (YYYY-MM-DD), both included; `actor` is part of a name or email. */
export type AuditLogFilters = Partial<Record<'action' | 'actor' | 'from' | 'to', string>>
export async function listAuditLogs(filters: AuditLogFilters = {}, page = 1) {
  return parse(api.get('/admin/audit-logs', { params: { ...filters, page } }), z.object({
    data: z.array(z.object({
      row_ref: z.string(), actor: z.string().nullable(), actor_email: z.string().nullable(), actor_role: z.string().nullable(),
      action: z.string(), auditable_type: z.string().nullable(), subject: z.string().nullable(), auditable_ref: z.string().nullable(), reason: z.string().nullable(),
      changes: z.unknown(), request_id: z.string().nullable(), created_at: z.string().nullable(),
    })), meta: metaSchema,
  }))
}

/** Editorial spotlight picks (recognition audit R-3). Every pick and early end needs a reason, kept in the audit log. */
const spotlightPickSchema = z.object({
  id: z.string(), supplier: z.object({ name: z.string(), slug: z.string() }), kind: z.enum(['supplier_of_the_week', 'new_supplier']),
  label: z.string(), starts_at: z.string(), ends_at: z.string(),
  // Only in the list: false when the business is no longer public, whatever the dates.
  showing: z.boolean().optional(),
})
export type SpotlightPick = z.infer<typeof spotlightPickSchema>
export const adminSpotlightKey = ['admin', 'spotlight'] as const
export async function listSpotlight() {
  return (await parse(api.get('/admin/spotlight'), z.object({ data: z.array(spotlightPickSchema) }))).data
}
export async function createSpotlight(input: { supplier: string; kind: SpotlightPick['kind']; starts_at: string; ends_at: string; reason: string }) {
  return (await parse(api.post('/admin/spotlight', input), z.object({ data: spotlightPickSchema }))).data
}
export async function endSpotlight(pickId: string, reason: string) {
  return (await parse(api.post('/admin/spotlight/' + encodeURIComponent(pickId) + '/end', { reason }), z.object({ data: spotlightPickSchema }))).data
}
