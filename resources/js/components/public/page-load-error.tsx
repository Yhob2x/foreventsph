import { Link } from '@inertiajs/react'
import { FormAlert } from '@/components/auth/form-alert'
import { toApiError } from '@/lib/api'

/** A public page that could not load: "not found" only when the server says so, otherwise the error with a retry. */
export function PageLoadError({ error, title, text, back, onRetry }: { error: unknown; title: string; text: string; back: string; onRetry: () => void }) {
  const apiError = toApiError(error)
  const missing = apiError.status === 404
  return (
    <div className="mx-auto max-w-7xl px-4 py-16">
      <h1 className="text-2xl font-semibold">{missing ? title : 'This page could not load'}</h1>
      {missing ? <p className="mt-2 text-muted-foreground">{text}</p> : <div className="mt-4 max-w-xl"><FormAlert error={apiError} onRetry={onRetry} /></div>}
      <Link href="/?view=suppliers" className="mt-4 inline-flex min-h-11 items-center underline">{back}</Link>
    </div>
  )
}
