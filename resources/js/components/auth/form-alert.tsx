import type { ApiError } from '@/lib/api'

/**
 * Error with the request id as a support reference and, for failed page loads, a retry
 * (UI_UX_GUIDELINES §14).
 */
export function FormAlert({ error, onRetry }: { error: ApiError | null; onRetry?: () => void }) {
  if (!error) return null

  return (
    <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
      <p className="text-destructive">{error.message}</p>
      {/* A 422 is something the person can correct, so a support reference would only distract. */}
      {error.requestId && error.status !== 422 && <p className="mt-1 text-xs text-muted-foreground">Error reference: {error.requestId}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-11 items-center rounded-full border border-border bg-white px-4 font-semibold hover:border-foreground">
          Try again
        </button>
      )}
    </div>
  )
}
