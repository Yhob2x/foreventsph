import type { ApiError } from '@/lib/api'

/** Form-level error with the request id as a support reference (UI_UX_GUIDELINES §14). */
export function FormAlert({ error }: { error: ApiError | null }) {
  if (!error) return null

  return (
    <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
      <p className="text-destructive">{error.message}</p>
      {error.requestId && <p className="mt-1 text-xs text-muted-foreground">Error reference: {error.requestId}</p>}
    </div>
  )
}
