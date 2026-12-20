import { useEffect, useRef, useState } from 'react'
import { env } from '@/lib/env'

type GoogleId = {
  initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void
  renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } }
  }
}

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client'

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
        google.renderButton(ref.current, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', width: 320 })
      })
      .catch(() => !cancelled && setFailed(true))
    return () => {
      cancelled = true
    }
  }, [])

  if (failed) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Google sign-in is not available right now. Please try again later.
      </p>
    )
  }
  return <div ref={ref} className="min-h-11" />
}
