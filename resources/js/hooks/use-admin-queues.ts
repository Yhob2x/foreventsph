import { useQuery } from '@tanstack/react-query'
import { useMe } from '@/hooks/use-me'
import { adminPaymentsKey, listPayments } from '@/lib/admin/billing'
import { adminEventPlansKey, listAdminEventPlans } from '@/lib/admin/event-plans-api'
import { adminEventRequestsKey, listAdminEventRequests } from '@/lib/admin/event-requests-api'
import { adminReportsKey, listReports } from '@/lib/admin/reports-api'
import { listReviewRequests, reviewRequestsKey } from '@/lib/admin/review-requests-api'
import { adminSupportKey, listSupport } from '@/lib/admin/support-api'
import { adminSuppliersKey, adminVerificationKey, listSuppliers, listVerifications } from '@/lib/admin/review-api'

/**
 * How many items wait in each review queue, by page path; undefined while unknown or not allowed.
 * The keys are those of each queue page's first view, so the data is shared and a decision on the
 * page refreshes the count.
 */
export function useAdminQueues(): Record<string, number | undefined> {
  // New work shows up while the admin area stays open.
  const fresh = { staleTime: 60_000, refetchInterval: 60_000 }
  const { data: me } = useMe()
  const verifications = useQuery({ queryKey: [...adminVerificationKey, 'list', 'pending', 1], queryFn: () => listVerifications('pending', 1), ...fresh })
  const suppliers = useQuery({ queryKey: [...adminSuppliersKey, 'list', 'pending_review', 1], queryFn: () => listSuppliers('pending_review', 1), ...fresh })
  const reports = useQuery({ queryKey: [...adminReportsKey, 'open', 1], queryFn: () => listReports('open', 1), ...fresh })
  const reviews = useQuery({ queryKey: [...reviewRequestsKey, 1], queryFn: () => listReviewRequests(1), ...fresh })
  const requests = useQuery({ queryKey: [...adminEventRequestsKey, { status: 'submitted' }, 1], queryFn: () => listAdminEventRequests({ status: 'submitted' }, 1), ...fresh })
  const plans = useQuery({ queryKey: [...adminEventPlansKey, 'list', 'pending', 1], queryFn: () => listAdminEventPlans('pending', 1), ...fresh })
  const support = useQuery({ queryKey: [...adminSupportKey, 'list', 'waiting', 1], queryFn: () => listSupport('waiting', 1), ...fresh })
  const payments = useQuery({
    queryKey: [...adminPaymentsKey, 'pending', '', 1], queryFn: () => listPayments('pending', '', 1), ...fresh,
    enabled: me?.permissions.includes('payments.manage') ?? false,
  })

  return {
    '/admin/verifications': verifications.data?.meta.total,
    '/admin/publication-review': suppliers.data?.meta.total,
    '/admin/reports': reports.data?.meta.total,
    '/admin/review-requests': reviews.data?.meta.total,
    '/admin/event-requests': requests.data?.meta.total,
    '/admin/event-plans': plans.data?.meta.total,
    '/admin/payments': payments.data?.meta.total,
    '/admin/support': support.data?.meta.total,
  }
}
