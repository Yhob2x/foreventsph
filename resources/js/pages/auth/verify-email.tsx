import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link } from '@inertiajs/react'
import { useSearchParams } from '@/hooks/use-search-params'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { usePageTitle } from '@/hooks/use-page-title'
import { ApiError, toApiError } from '@/lib/api'
import { isTrustedVerifyUrl, meQueryKey, verifyEmail } from '@/lib/auth/api'

export function VerifyEmailPage() {
  usePageTitle('Verify your email')
  const [params] = useSearchParams()
  const verifyUrl = params.get('verify_url')
  const trusted = isTrustedVerifyUrl(verifyUrl)
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: ['auth', 'verify-email', verifyUrl],
    queryFn: () => verifyEmail(verifyUrl ?? ''),
    enabled: trusted,
    staleTime: Infinity,
    gcTime: 0,
  })

  useEffect(() => {
    if (query.isSuccess) void queryClient.invalidateQueries({ queryKey: meQueryKey })
  }, [query.isSuccess, queryClient])

  if (!trusted) {
    return (
      <AuthPage title="This verification link is not valid">
        <p>Open the link from your email again. You can request a new one from your supplier dashboard.</p>
        <Link href="/supplier" className="mt-6 inline-block text-brand-strong underline underline-offset-4">
          Go to your dashboard
        </Link>
      </AuthPage>
    )
  }

  if (query.isPending) {
    return (
      <AuthPage title="Verifying your email">
        <p role="status" aria-live="polite" className="text-muted-foreground">
          One moment…
        </p>
      </AuthPage>
    )
  }

  if (query.isError) {
    const error = toApiError(query.error)
    return (
      <AuthPage title="We could not verify your email">
        <FormAlert
          error={
            error.status === 403
              ? new ApiError({
                  message: 'This link is invalid or has expired. Request a new one from your dashboard.',
                  status: 403,
                  code: error.code,
                  requestId: error.requestId,
                })
              : error
          }
        />
        <Link href="/supplier" className="mt-6 inline-block text-brand-strong underline underline-offset-4">
          Go to your dashboard
        </Link>
      </AuthPage>
    )
  }

  return (
    <AuthPage title={query.data.already_verified ? 'Your email is already verified' : 'Your email is verified'}>
      <p role="status">Thank you. You can continue setting up your supplier profile.</p>
      <Link href="/supplier" className="mt-6 inline-block text-brand-strong underline underline-offset-4">
        Go to your dashboard
      </Link>
    </AuthPage>
  )
}

export default VerifyEmailPage
