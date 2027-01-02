import { useQuery } from '@tanstack/react-query'
import { getInquiries, getLeads, inquiriesKey, leadsKey } from '@/lib/supplier/api'

export const newInquiriesKey = (businessId: string) => [...inquiriesKey(businessId), 'new-count'] as const

/** Everything on one tab that waits for an answer: new ones, older ones with an unread message, and inquiries that were opened but not answered. */
export const waiting = (page: { meta: { total: number; unread_messages?: number; unanswered?: number } } | undefined) => page && page.meta.total + (page.meta.unread_messages ?? 0) + (page.meta.unanswered ?? 0)

/** New inquiries and unopened leads, shared by the dashboard's next steps and the tab badges (one cache entry each, no polling). */
export function useNewCounts(businessId: string | undefined) {
  const id = businessId ?? ''
  const inquiries = useQuery({ queryKey: newInquiriesKey(id), queryFn: () => getInquiries(id, { status: 'new' }), enabled: !!businessId })
  const leads = useQuery({ queryKey: [...leadsKey(id), 'new-count'], queryFn: () => getLeads(id, { status: 'delivered' }), enabled: !!businessId })
  return { inquiries, leads }
}
