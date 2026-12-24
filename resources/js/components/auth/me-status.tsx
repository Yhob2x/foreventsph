import { Link } from '@inertiajs/react'
import { FormAlert } from '@/components/auth/form-alert'
import { useMe } from '@/hooks/use-me'
import { usePageUrl } from '@/hooks/use-search-params'
import { toApiError } from '@/lib/api'

/** For pages that need the signed-in account and do not have it yet: loading, why it failed with a retry, or signed out meanwhile (the server never opens these pages for a guest). */
export function MeStatus() {
  const me = useMe()
  const { pathname, search } = usePageUrl()
  const signIn = pathname.startsWith('/supplier') ? '/supplier/login' : pathname.startsWith('/admin') ? '/admin/login' : `/sign-in?redirect=${encodeURIComponent(pathname + search)}`
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-16">
      {me.isPending ? <p role="status" className="text-muted-foreground">Loading…</p>
        : me.isError ? <FormAlert error={toApiError(me.error)} onRetry={() => void me.refetch()} />
        : me.data === null && <p>You are signed out. <Link href={signIn} className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline">Sign in</Link></p>}
    </div>
  )
}
