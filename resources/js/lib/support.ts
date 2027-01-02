import { z } from 'zod'
import { api, API_BASE, toApiError, UPLOAD_TIMEOUT } from '@/lib/api'
import { supportMessageSchema } from '@/lib/help'

/** Mirrors App\Http\Controllers\Api\MySupportTicketController (WP-9.18). */
export const SUPPORT_STATUSES = ['new', 'open', 'in_progress', 'waiting_for_customer', 'waiting_for_admin', 'resolved', 'closed'] as const
export type SupportStatus = (typeof SUPPORT_STATUSES)[number]
export const isDone = (status: SupportStatus) => status === 'resolved' || status === 'closed'

/** What each topic covers, for the person who chooses one. The order is the order of the form. */
export const SUPPORT_CATEGORIES = {
  account: { label: 'Account & Login', hint: 'Signing in, your name, email or deleting your account.' },
  profile: { label: 'Profile & Business Information', hint: 'Your business name, page, areas or contact details.' },
  verification: { label: 'Supplier Verification', hint: 'The Verified badge, or the proof you sent.' },
  services: { label: 'Services & Packages', hint: 'Adding, changing or showing services, packages and prices.' },
  portfolio: { label: 'Portfolio & Photos', hint: 'Photos, albums and videos.' },
  subscription: { label: 'Subscription & Plans', hint: 'What a plan includes, the free trial, changing or ending a plan.' },
  billing: { label: 'Billing & Payments', hint: 'A payment you sent, or a refund. Add the reference number.' },
  technical: { label: 'Technical Issue', hint: 'Something does not load or work. Tell us which page and what you see.' },
  problem: { label: 'Report a Problem', hint: 'Something wrong with a supplier, a customer or what they posted.' },
  other: { label: 'Other', hint: 'Inquiries, offers, event plans or anything else.' },
} as const
export type SupportCategory = keyof typeof SUPPORT_CATEGORIES
const categories = Object.keys(SUPPORT_CATEGORIES) as [SupportCategory, ...SupportCategory[]]
export const supportCategorySchema = z.enum(categories)
export const supportStatusSchema = z.enum(SUPPORT_STATUSES)

/** The person's words for a status, and what happens next. */
export const MY_STATUS: Record<SupportStatus, { label: string; text: string }> = {
  new: { label: 'Received', text: 'We got your ticket. A person answers, so it can take some time.' },
  open: { label: 'Open', text: 'We have seen your ticket and will answer here.' },
  in_progress: { label: 'In progress', text: 'We are working on this.' },
  waiting_for_customer: { label: 'Waiting for you', text: 'We answered. Reply below if you need more help or we asked you something.' },
  waiting_for_admin: { label: 'Waiting for us', text: 'We got your reply and will answer here.' },
  resolved: { label: 'Resolved', text: 'We think this is solved.' },
  closed: { label: 'Closed', text: 'This ticket is finished and takes no more messages.' },
}

const ticketSchema = z.object({
  id: z.string(),
  number: z.string(),
  category: supportCategorySchema,
  subject: z.string(),
  status: supportStatusSchema,
  unread: z.number(),
  created_at: z.string().nullable(),
  last_message_at: z.string().nullable(),
})
const ticketDetailSchema = ticketSchema.extend({ messages: z.array(supportMessageSchema), has_earlier: z.boolean() })
const pageSchema = z.object({
  data: z.array(ticketSchema),
  meta: z.object({ current_page: z.number(), last_page: z.number(), per_page: z.number(), total: z.number() }),
})
export type MyTicket = z.infer<typeof ticketSchema>

export const myTicketsKey = ['me', 'support-tickets'] as const
const path = (id: string) => `/me/support-tickets/${encodeURIComponent(id)}`

/** Files need a form body; without files it is the same body, so there is one way to send. */
export function supportBody(fields: Record<string, string>, files: File[]) {
  const body = new FormData()
  for (const [name, value] of Object.entries(fields)) body.append(name, value)
  files.forEach((file) => body.append('files[]', file))
  return body
}

export async function listMyTickets(page: number) {
  try {
    return pageSchema.parse((await api.get('/me/support-tickets', { params: { page } })).data)
  } catch (error) {
    throw toApiError(error)
  }
}

/** The newest messages, or the page above the message `before`. */
export async function getMyTicket(id: string, before?: string) {
  try {
    return z.object({ data: ticketDetailSchema }).parse((await api.get(path(id), { params: { before } })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function openTicket(input: { category: string; subject: string; body: string }, files: File[]): Promise<MyTicket> {
  try {
    return z.object({ data: ticketSchema }).parse((await api.post('/me/support-tickets', supportBody(input, files), { timeout: UPLOAD_TIMEOUT })).data).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function replyToTicket(id: string, body: string, files: File[], reopen: boolean): Promise<void> {
  try {
    await api.post(`${path(id)}/messages`, supportBody(reopen ? { body, reopen: '1' } : { body }, files), { timeout: UPLOAD_TIMEOUT })
  } catch (error) {
    throw toApiError(error)
  }
}

/** Private files: these addresses check the session, and always answer with a download. */
export const myFileUrl = (ticket: string, file: string) => `${API_BASE}${path(ticket)}/attachments/${encodeURIComponent(file)}`
export const adminFileUrl = (ticket: string, file: string) => `${API_BASE}/admin/support/${encodeURIComponent(ticket)}/attachments/${encodeURIComponent(file)}`
