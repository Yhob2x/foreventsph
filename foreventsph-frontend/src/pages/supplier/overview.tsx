import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { logout, meQueryKey, resendVerificationEmail } from '@/lib/auth/api'

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft — not visible to customers',
  pending_review: 'Waiting for review',
  published: 'Published',
  suspended: 'Suspended',
}

/** Supplier overview placeholder (WP-1.2). Profile, portfolio and inquiries arrive in later work packages. */
export function SupplierOverviewPage() {
  usePageTitle('Supplier dashboard')
  const { data: me } = useMe()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const resend = useMutation({ mutationFn: () => resendVerificationEmail() })
  const signOut = useMutation({
    mutationFn: () => logout(),
    onSettled: () => {
      queryClient.setQueryData(meQueryKey, null)
      void navigate('/supplier/login', { replace: true })
    },
  })

  if (!me) return null
  const business = me.suppliers[0]

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      {!me.email_verified && (
        <section aria-labelledby="verify-heading" className="mb-8 rounded-md border border-border bg-muted px-4 py-4">
          <h2 id="verify-heading" className="font-medium">
            Verify your email address
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            We sent a link to {me.email}. Verify it so customers&apos; inquiries can reach you.
          </p>
          {resend.isSuccess ? (
            <p role="status" className="mt-3 text-sm">
              {resend.data}
            </p>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="mt-3 h-11"
              disabled={resend.isPending}
              onClick={() => resend.mutate()}
            >
              {resend.isPending ? 'Sending…' : 'Send a new link'}
            </Button>
          )}
          {resend.isError && (
            <div className="mt-3">
              <FormAlert error={toApiError(resend.error)} />
            </div>
          )}
        </section>
      )}

      <p className="text-sm text-muted-foreground">Signed in as {me.name}</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">{business?.name ?? 'Your supplier account'}</h1>
      {business && (
        <p className="mt-2 text-sm">
          Profile status: <span className="font-medium">{STATUS_LABEL[business.status] ?? business.status}</span>
        </p>
      )}

      <section aria-labelledby="next-heading" className="mt-10">
        <h2 id="next-heading" className="text-lg font-medium">
          What&apos;s next
        </h2>
        <p className="mt-2 text-muted-foreground">
          Profile editing, portfolio uploads and inquiries are being built. Your account and business name are saved.
        </p>
      </section>

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="mt-10 h-11"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
      >
        {signOut.isPending ? 'Signing out…' : 'Sign out'}
      </Button>
    </div>
  )
}
