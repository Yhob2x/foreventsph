import { useMutation, useQueryClient } from '@tanstack/react-query'
import qrcode from 'qrcode-generator'
import { useState, type FormEvent } from 'react'
import { Link } from '@inertiajs/react'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { Button } from '@/components/ui/button'
import { useMe } from '@/hooks/use-me'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import { confirmTwoFactorSetup, meQueryKey, startTwoFactorSetup } from '@/lib/auth/api'

function qrDataUrl(text: string) {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  return qr.createDataURL(5, 2)
}

/** Admin two-factor sign-in setup (MASTER_BLUEPRINT §13): scan, confirm with a code, save recovery codes. */
export function AdminTwoFactorPage() {
  usePageTitle('Two-factor sign-in')
  const { data: me } = useMe()
  const queryClient = useQueryClient()
  const [code, setCode] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const start = useMutation({ mutationFn: startTwoFactorSetup })
  const confirm = useMutation({
    mutationFn: () => confirmTwoFactorSetup(code.trim()),
    onSuccess: (codes) => {
      setRecoveryCodes(codes)
      void queryClient.invalidateQueries({ queryKey: meQueryKey })
    },
  })

  function onConfirm(event: FormEvent) {
    event.preventDefault()
    confirm.mutate()
  }

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Two-factor sign-in</h1>
        <p className="mt-1 text-muted-foreground">
          Admin accounts need a code from an authenticator app (for example Google Authenticator or Microsoft Authenticator) every time they sign in.
        </p>
      </div>

      {me?.two_factor_setup_required && !recoveryCodes && (
        <p role="status" className="rounded-lg border border-border bg-muted p-4 text-sm">Set up two-factor sign-in to use the admin area.</p>
      )}

      {recoveryCodes ? (
        <section className="grid gap-4 rounded-xl border border-border p-5">
          <h2 className="text-lg font-semibold">Two-factor sign-in is on</h2>
          <p className="text-sm text-muted-foreground">
            Save these recovery codes somewhere safe, such as a password manager. Each one works once if you lose your phone. They are shown only now.
          </p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-sm">
            {recoveryCodes.map((item) => <li key={item} className="rounded-md bg-muted px-3 py-2">{item}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join('\n'))}>Copy codes</Button>
            <Button asChild><Link href="/admin">I saved them, continue</Link></Button>
          </div>
        </section>
      ) : me?.two_factor_enabled ? (
        <section className="rounded-xl border border-border p-5">
          <h2 className="text-lg font-semibold">Two-factor sign-in is on</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Lost your phone and your recovery codes? Ask the server owner to run <code>php artisan app:reset-admin-two-factor {me.email}</code>, then set it up again.
          </p>
        </section>
      ) : !start.data ? (
        <section className="grid gap-3 rounded-xl border border-border p-5">
          <FormAlert error={start.isError ? toApiError(start.error) : null} />
          <p className="text-sm">Install an authenticator app on your phone first, then start.</p>
          <Button className="w-fit" onClick={() => start.mutate()} disabled={start.isPending}>{start.isPending ? 'Starting…' : 'Start setup'}</Button>
        </section>
      ) : (
        <section className="grid gap-5 rounded-xl border border-border p-5">
          <div>
            <h2 className="text-lg font-semibold">1. Scan this code with your authenticator app</h2>
            <img src={qrDataUrl(start.data.otpauth_url)} alt="QR code for adding foreventsPh to your authenticator app" className="mt-3 size-48 rounded-md border border-border" />
            <p className="mt-3 text-sm text-muted-foreground">Can't scan? Enter this key in the app instead:</p>
            <p className="mt-1 break-all rounded-md bg-muted px-3 py-2 font-mono text-sm">{start.data.secret.match(/.{1,4}/g)?.join(' ')}</p>
          </div>
          <form onSubmit={onConfirm} className="grid gap-4">
            <h2 className="text-lg font-semibold">2. Enter the 6-digit code the app shows</h2>
            <FormAlert error={confirm.isError ? toApiError(confirm.error) : null} />
            <FormField id="setup-code" label="Authentication code" autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} />
            <Button type="submit" className="w-fit" disabled={confirm.isPending || code.trim().length < 6}>{confirm.isPending ? 'Checking…' : 'Turn on two-factor sign-in'}</Button>
          </form>
        </section>
      )}
    </div>
  )
}

export default AdminTwoFactorPage
