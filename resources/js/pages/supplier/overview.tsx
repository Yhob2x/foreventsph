import { useMutation } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { resendVerificationEmail } from '@/lib/auth/api'

const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft — not visible to customers',
  pending_review: 'Waiting for review',
  published: 'Published',
  suspended: 'Suspended',
}

/** Supplier overview. Counters and analytics arrive with WP-2.6; portfolio and inquiries in later work packages. */
export function SupplierOverviewPage() {
  usePageTitle('Supplier dashboard')
  const { data: me } = useMe()
  // The business chosen in the profile (slug or ?business=), not simply the first one.
  const { active: business } = useActiveBusiness()

  const resend = useMutation({ mutationFn: () => resendVerificationEmail() })

  if (!me) return null

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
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

      <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
      <p className="mt-1 text-sm text-muted-foreground">Signed in as {me.name}</p>
      {business && (
        <p className="mt-2 text-sm">
          Profile status: <span className="font-medium">{STATUS_LABEL[business.status] ?? business.status}</span>
        </p>
      )}

      <section aria-labelledby="next-heading" className="mt-10">
        <h3 id="next-heading" className="text-lg font-medium">
          What&apos;s next
        </h3>
        <p className="mt-2 text-muted-foreground">
          Add your photos, services and packages, then start verification. An admin reviews your business before it
          is published. Customers&apos; inquiries arrive in the Inquiries tab.
        </p>
      </section>

    </div>
  )
}

export default SupplierOverviewPage
