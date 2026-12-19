import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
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

  const resend = useMutation({ mutationFn: () => resendVerificationEmail() })

  if (!me) return null
  const business = me.suppliers[0]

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
          Complete your business profile, services, packages and portfolio. The supplier inquiry inbox is available;
          the public customer inquiry form and contact verification are still in development.
        </p>
        <Button asChild size="lg" className="mt-4 h-11">
          <Link to={business ? `/supplier/profile?business=${business.id}` : '/supplier/profile'}>Edit business profile</Link>
        </Button>
      </section>

    </div>
  )
}
