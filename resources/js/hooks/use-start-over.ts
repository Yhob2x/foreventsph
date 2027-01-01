import { useQueryClient } from '@tanstack/react-query'

/**
 * For links to Home: they start over, as Behance's Explore does: back to the top and a fresh first page
 * of work, even when the visitor is already on / (where the link alone would do nothing).
 */
export function useStartOver() {
  const queryClient = useQueryClient()
  return () => {
    window.scrollTo(0, 0)
    void queryClient.resetQueries({ queryKey: ['public-feed'] })
  }
}
