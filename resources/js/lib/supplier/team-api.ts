import { z } from 'zod'
import { api, toApiError } from '@/lib/api'

const memberSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  role: z.enum(['owner', 'editor']),
  joined_at: z.string().nullable(),
  is_you: z.boolean(),
  read_only: z.boolean().optional(),
})

const inviteSchema = z.object({
  id: z.number(),
  email: z.string(),
  role: z.string(),
  expires_at: z.string(),
})

const teamSchema = z.object({
  members: z.array(memberSchema),
  invites: z.array(inviteSchema),
  can_manage: z.boolean(),
  // max null = unlimited.
  seats: z.object({ used: z.number(), max: z.number().nullable() }),
})

const activitySchema = z.object({
  id: z.number(),
  action: z.string(),
  actor: z.string().nullable(),
  details: z.record(z.string(), z.unknown()).nullable(),
  created_at: z.string().nullable(),
})

const invitePreviewSchema = z.object({
  business: z.string(),
  role: z.string(),
  email_hint: z.string(),
  usable: z.boolean(),
  expires_at: z.string(),
})

export type Team = z.infer<typeof teamSchema>
export type TeamMember = z.infer<typeof memberSchema>
export type TeamInvite = z.infer<typeof inviteSchema>
export type TeamActivity = z.infer<typeof activitySchema>
export type InvitePreview = z.infer<typeof invitePreviewSchema>

export const teamKey = (businessId: string) => ['supplier', 'businesses', businessId, 'team'] as const
export const teamActivityKey = (businessId: string, page: number) => [...teamKey(businessId), 'activity', page] as const

const base = (businessId: string) => `/supplier/businesses/${encodeURIComponent(businessId)}/team`

/** Parses the response body with `schema`; `wrapped` unwraps the `{ data }` envelope. */
async function call<T>(request: Promise<{ data: unknown }>, schema: z.ZodType<T>, wrapped = true): Promise<T> {
  try {
    const body = (await request).data
    return wrapped ? z.object({ data: schema }).parse(body).data : schema.parse(body)
  } catch (error) {
    throw toApiError(error)
  }
}

async function send(request: Promise<unknown>): Promise<void> {
  try {
    await request
  } catch (error) {
    throw toApiError(error)
  }
}

export const fetchTeam = (businessId: string) => call(api.get(base(businessId)), teamSchema)
export const createInvite = (businessId: string, email: string) =>
  call(api.post(`${base(businessId)}/invites`, { email, role: 'editor' }), inviteSchema.extend({ link: z.string() }))
export const revokeInvite = (businessId: string, inviteId: number) => send(api.delete(`${base(businessId)}/invites/${inviteId}`))
export const removeMember = (businessId: string, memberId: string) => send(api.delete(`${base(businessId)}/members/${encodeURIComponent(memberId)}`))
export const leaveTeam = (businessId: string) => send(api.post(`${base(businessId)}/leave`))
export const transferOwnership = (businessId: string, memberId: string, confirmName: string) =>
  send(api.post(`${base(businessId)}/transfer`, { user: memberId, confirm_name: confirmName }))
export const fetchTeamActivity = (businessId: string, page: number) =>
  call(api.get(`${base(businessId)}/activity`, { params: { page } }), z.object({
    data: z.array(activitySchema),
    meta: z.object({ current_page: z.number(), last_page: z.number(), total: z.number() }),
  }), false)

export const fetchInvite = (token: string) => call(api.get(`/supplier-invites/${encodeURIComponent(token)}`), invitePreviewSchema)
export const acceptInvite = (token: string) =>
  call(api.post(`/supplier-invites/${encodeURIComponent(token)}/accept`), z.object({ business: z.object({ id: z.string(), slug: z.string(), name: z.string() }) }))

const ACTION_LABEL: Record<string, string> = {
  'supplier.team.invite_created': 'Invited',
  'supplier.team.invite_renewed': 'Made a new invite link for',
  'supplier.team.invite_revoked': 'Cancelled the invite for',
  'supplier.team.invite_accepted': 'Joined the team',
  'supplier.team.member_removed': 'Removed',
  'supplier.team.member_left': 'Left the team',
  'supplier.team.ownership_transferred': 'Transferred ownership to',
  'payment.submitted': 'Sent a plan payment',
  'payment.withdrawn': 'Withdrew a plan payment',
  'payment.confirmed': 'Plan payment confirmed',
  'payment.rejected': 'Plan payment not accepted',
  'payment.refunded': 'Plan payment refunded',
  'subscription.extended': 'Plan extended',
  'subscription.replaced': 'Plan replaced',
  'subscription.cancel_requested': 'Set the plan to end after this period',
  'subscription.resumed': 'Kept the plan after all',
}

/** "Ana Cruz: Invited ben@example.com", in plain words. */
export function activityText(entry: TeamActivity): string {
  const d = entry.details ?? {}
  const target = typeof d.to_name === 'string' ? d.to_name
    : entry.action === 'supplier.team.member_removed' && typeof d.name === 'string' ? d.name
      : typeof d.email === 'string' ? d.email : ''
  const label = ACTION_LABEL[entry.action] ?? 'Plan updated'
  return [entry.actor ? `${entry.actor}:` : null, label, target].filter(Boolean).join(' ')
}
