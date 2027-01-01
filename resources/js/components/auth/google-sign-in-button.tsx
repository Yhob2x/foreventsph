import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { env } from '@/lib/env'
import { copyToClipboard } from '@/lib/public/share'

type GoogleId = {
  initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

// `hl`: the button's `locale` option alone still shows the visitor's own language.
const SCRIPT_SRC = 'https://accounts.google.com/gsi/client?hl=en'

function loadScript(): Promise<void> {
  if (window.google?.accounts.id) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_SRC
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Google sign-in could not load.'))
    document.head.appendChild(script)
  })
}

/** Pages opened inside Facebook, Messenger, Instagram or any Android app's own browser ("wv"). */
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|; wv\)/

/** Google blocks sign-in inside other apps. The button stays below it, in case it does work there. */
function InAppNotice() {
  const [copied, setCopied] = useState<boolean | null>(null)
  if (!IN_APP.test(navigator.userAgent)) return null
  return (
    <div className="mb-4 grid justify-items-start gap-3 rounded-md border border-warning/40 bg-warning/10 p-4 text-sm">
      <p className="font-semibold">Open this page in Chrome or Safari to sign in</p>
      <p>Google often blocks sign-in inside apps like Messenger and Facebook. Open the app's menu and choose to open the page in your browser, or copy the link and paste it there.</p>
      <Button type="button" variant="outline" className="h-11" onClick={async () => setCopied(await copyToClipboard(window.location.href))}>Copy link</Button>
      <p role="status" className="empty:hidden">{copied === true && 'Link copied. Paste it in Chrome or Safari.'}{copied === false && 'This app does not allow copying. Press and hold the address below to copy it.'}</p>
      {copied === false && <input readOnly aria-label="Page address" value={window.location.href} onFocus={(event) => event.currentTarget.select()} className="h-11 w-full rounded-md border border-input bg-background px-3 text-base" />}
    </div>
  )
}

/** Google Identity Services button (ADR-0004). Hands the ID token to the caller. */
export function GoogleSignInButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const callback = useRef(onCredential)
  const [failed, setFailed] = useState(!env.VITE_GOOGLE_CLIENT_ID)

  useEffect(() => {
    callback.current = onCredential
  }, [onCredential])

  useEffect(() => {
    if (!env.VITE_GOOGLE_CLIENT_ID) return
    let cancelled = false
    loadScript()
      .then(() => {
        const google = window.google?.accounts.id
        if (cancelled || !google || !ref.current) return
        google.initialize({ client_id: env.VITE_GOOGLE_CLIENT_ID, callback: (response) => callback.current(response.credential) })
        google.renderButton(ref.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', logo_alignment: 'center', width: Math.min(400, ref.current.clientWidth || 320), locale: 'en' })
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [])

  if (failed) {
    return (
      <div>
        <InAppNotice />
        <p role="alert" className="text-sm text-destructive">
          Google sign-in is not available right now. Please try again later.
        </p>
      </div>
    )
  }
  return (
    <div>
      <InAppNotice />
      <div ref={ref} className="min-h-11" />
    </div>
  )
}
