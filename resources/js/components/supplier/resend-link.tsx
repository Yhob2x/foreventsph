import { useMutation } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { resendVerificationEmail } from '@/lib/auth/api'

/** "Send a new link" for an email address that is not verified yet. */
export function ResendLink() {
  const resend = useMutation({ mutationFn: () => resendVerificationEmail() })
  return (
    <>
      {resend.isSuccess
        ? <p role="status" className="mt-3 text-sm">{resend.data}</p>
        : <Button type="button" variant="outline" size="lg" className="mt-3 h-11" disabled={resend.isPending} onClick={() => resend.mutate()}>{resend.isPending ? 'Sending…' : 'Send a new link'}</Button>}
      {resend.isError && <div className="mt-3"><FormAlert error={toApiError(resend.error)} /></div>}
    </>
  )
}
