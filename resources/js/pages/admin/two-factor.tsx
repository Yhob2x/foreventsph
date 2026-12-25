import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from '@inertiajs/react'
import { AuthPage } from '@/components/auth/auth-page'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { SubmitButton } from '@/components/auth/submit-button'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { confirmTwoFactorSetup, startTwoFactorSetup } from '@/lib/auth/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { copyToClipboard } from '@/lib/public/share'
import { toast } from '@/lib/toast'

const copy = async (text: string) => {
  const copied = await copyToClipboard(text)
  toast(copied ? 'Copied' : 'Copy failed. Write it down instead.', copied ? undefined : { tone: 'error' })
}

/** The codes are never sent again, so leaving by accident asks first. */
function RecoveryCodes({ codes }: { codes: string[] }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])
  return (
    <section className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">Save your recovery codes</h1>
      <p className="mt-2 text-muted-foreground">
        The second step is on. If you lose your phone, each of these codes signs you in once. Keep them on paper or in a password manager. They are shown only now.
      </p>
      <ul className="mt-8 grid grid-cols-2 gap-2 font-mono">
        {codes.map((code) => <li key={code} className="rounded-md bg-muted px-3 py-2 text-center">{code}</li>)}
      </ul>
      <div className="mt-6 grid gap-3">
        <Button type="button" variant="outline" className="h-11" onClick={() => void copy(codes.join('\n'))}>Copy the codes</Button>
        <Button asChild className="h-11"><Link href="/admin" replace>I saved them, open the admin area</Link></Button>
      </div>
    </section>
  )
}

/** A super admin sets up the second sign-in step (BR-313). The server opens this page only until that is done. */
export function AdminTwoFactorPage() {
  usePageTitle('Set up the second sign-in step')
  const [code, setCode] = useState('')
  const start = useMutation({ mutationFn: startTwoFactorSetup })
  const confirm = useMutation({ mutationFn: () => confirmTwoFactorSetup(code) })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    confirm.mutate()
  }

  if (confirm.data) return <RecoveryCodes codes={confirm.data} />

  const error = confirm.error ? withFieldMessage(confirm.error) : null
  const key = start.data?.secret.match(/.{1,4}/g)?.join(' ')
  return (
    <AuthPage
      title="Set up the second sign-in step"
      intro="A super admin can change plans, payments and other admins, so a password alone is not enough. From now on you also enter a code from your phone."
    >
      {!start.data ? (
        <div className="grid gap-5">
          <FormAlert error={start.error ? toApiError(start.error) : null} />
          <p>First install an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator. Any app that shows 6-digit codes works.</p>
          <Button className="h-11 w-full" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? 'Preparing…' : 'I have the app, continue'}</Button>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="grid gap-8">
          <section>
            <h2 className="text-lg font-semibold">1. Add foreventsPh to the app</h2>
            <p className="mt-1 text-sm text-muted-foreground">Scan this picture with the app.</p>
            <img src={`data:image/svg+xml,${encodeURIComponent(start.data.qr_svg)}`} alt="QR code that adds foreventsPh to your authenticator app" className="mt-3 size-52 rounded-md border border-border bg-white p-3" />
            <p className="mt-4 text-sm text-muted-foreground">Cannot scan it, or using this phone? Type this key in the app:</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-md bg-muted px-3 py-2 break-words">{key}</code>
              <Button type="button" variant="outline" className="h-11" onClick={() => void copy(start.data.secret)}>Copy key</Button>
            </div>
          </section>
          <section className="grid gap-4">
            <h2 className="text-lg font-semibold">2. Enter the code the app shows</h2>
            <FormAlert error={error?.status === 422 ? null : error} />
            <FormField
              id="code"
              label="6-digit code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              error={error?.status === 422 ? error.message : undefined}
            />
            <SubmitButton pending={confirm.isPending} label="Turn on" pendingLabel="Checking…" />
          </section>
        </form>
      )}
    </AuthPage>
  )
}

export default AdminTwoFactorPage
