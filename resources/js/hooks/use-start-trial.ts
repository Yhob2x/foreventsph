import { useMutation, useQueryClient } from '@tanstack/react-query'
import { startTrial } from '@/lib/supplier/billing'

/** Starts the free trial (WP-4.8). Everything of the business is asked again, because the plan changes most of its pages. */
export function useStartTrial(businessId: string, onStarted?: () => unknown) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => startTrial(businessId),
    onSuccess: () => {
      // Not awaited: the result shows at once, while the other pages load again.
      void client.invalidateQueries({ queryKey: ['supplier'] })
      return onStarted?.()
    },
  })
}
