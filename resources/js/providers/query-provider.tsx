import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { ApiError } from '@/lib/api'
import { watchUser } from '@/lib/auth/session'

function createQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // Never retry client errors (4xx); retry network/5xx once.
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status !== null && error.status < 500) && failureCount < 1,
      },
    },
  })
  watchUser(client)
  return client
}

/** Server-state cache for the whole app (TanStack Query). */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient)
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
