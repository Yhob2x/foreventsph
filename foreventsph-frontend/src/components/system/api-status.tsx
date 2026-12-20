import { useQuery } from '@tanstack/react-query'
import { AlertCircleIcon, CheckCircleIcon, LoaderIcon, RefreshIcon, WarningIcon } from 'dafyn'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { fetchHealth } from '@/lib/system/health'

/**
 * Phase 0 connection check: proves the React app can reach the Laravel API
 * across origins (CORS) and reports the API's database status.
 */
export function ApiStatus() {
  const query = useQuery({ queryKey: ['system', 'health'], queryFn: fetchHealth, retry: false })

  return (
    <section aria-labelledby="api-status-heading" className="rounded-xl border border-border bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="api-status-heading" className="text-base font-semibold">
            API connection
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Frontend ↔ Laravel API health check (development).</p>
        </div>
        <Button
          variant="outline"
          size="lg"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          aria-label="Check API connection again"
        >
          <RefreshIcon aria-hidden className={query.isFetching ? 'animate-spin' : undefined} />
          Recheck
        </Button>
      </div>

      <div className="mt-5" role="status" aria-live="polite">
        {query.isPending ? (
          <StatusLine icon={<LoaderIcon aria-hidden className="size-5 animate-spin text-muted-foreground" />}>
            Checking the API…
          </StatusLine>
        ) : query.isError ? (
          <StatusLine icon={<AlertCircleIcon aria-hidden className="size-5 text-destructive" />}>
            <span className="font-medium text-destructive">API unreachable.</span>{' '}
            {query.error instanceof ApiError ? query.error.message : 'Unexpected error.'}
          </StatusLine>
        ) : query.data.status === 'ok' ? (
          <StatusLine icon={<CheckCircleIcon aria-hidden className="size-5 text-success" />}>
            <span className="font-medium text-success">Connected.</span> API {query.data.version} and database are
            healthy.
          </StatusLine>
        ) : (
          <StatusLine icon={<WarningIcon aria-hidden className="size-5 text-warning" />}>
            <span className="font-medium text-warning">API reachable, database unavailable.</span> Check the MySQL
            settings in the API&apos;s .env.
          </StatusLine>
        )}
      </div>

      {query.data ? (
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
          <dt className="text-muted-foreground">Service</dt>
          <dd>{query.data.service}</dd>
          <dt className="text-muted-foreground">Environment</dt>
          <dd>{query.data.environment}</dd>
          <dt className="text-muted-foreground">Database</dt>
          <dd>{query.data.checks.database}</dd>
          <dt className="text-muted-foreground">Server time</dt>
          <dd>
            <time dateTime={query.data.time}>{new Date(query.data.time).toLocaleString('en-PH')}</time>
          </dd>
        </dl>
      ) : null}
    </section>
  )
}

function StatusLine({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span>{children}</span>
    </p>
  )
}
