import type { ComponentProps } from 'react'
import { Link } from '@inertiajs/react'

/** "I agree to the Terms of Use and the Privacy Notice", asked once when an account is created. */
export function TermsCheckbox({ error, ...inputProps }: ComponentProps<'input'> & { error?: string }) {
  return (
    <div className="grid gap-2">
      <div className="flex items-start gap-3">
        <input
          id="accept_terms"
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 accent-primary"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'accept_terms-error' : undefined}
          {...inputProps}
        />
        <label htmlFor="accept_terms" className="text-sm leading-6">
          I agree to the{' '}
          <Link href="/terms" className="text-brand-strong underline underline-offset-4">
            Terms of Use
          </Link>{' '}
          and the{' '}
          <Link href="/privacy" className="text-brand-strong underline underline-offset-4">
            Privacy Notice
          </Link>
          .
        </label>
      </div>
      {error && (
        <p id="accept_terms-error" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
