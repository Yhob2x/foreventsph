import { Link } from '@inertiajs/react'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useMe } from '@/hooks/use-me'
import type { ApiError } from '@/lib/api'

export const NOT_A_BOOKING = 'This is not a booking or payment. You and the supplier agree the details directly.'

/**
 * Accept a proposal or "Share my contact" (WP-3.4, BR-171, BR-185). Both share the customer's account contact
 * with this supplier only, so the current consent wording must be ticked first; the server records its version.
 */
export function ContactConsentDialog({ mode, supplierName, consent, open, onOpenChange, pending, error, onConfirm }: {
  mode: 'accept' | 'share'
  supplierName: string
  consent: string | null | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  pending: boolean
  error: ApiError | null
  onConfirm: () => void
}) {
  const [agreed, setAgreed] = useState(false)
  const accept = mode === 'accept'
  const { data: me } = useMe()
  const noMobile = !!me && !me.mobile_number
  const shared = noMobile ? 'name and email address' : 'name, email address and mobile number'

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setAgreed(false); onOpenChange(next) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{accept ? `Accept ${supplierName}'s proposal?` : `Share your contact with ${supplierName}?`}</DialogTitle>
          <DialogDescription>
            {accept
              ? `${supplierName} will be told and will see your ${shared}. Other suppliers will not.`
              : `${supplierName} will see your ${shared} so they can contact you. Other suppliers will not. You are not accepting a proposal.`}
          </DialogDescription>
        </DialogHeader>
        {accept && <p className="rounded-md bg-muted p-3 text-sm font-medium">{NOT_A_BOOKING}</p>}
        {noMobile && (
          <p className="text-sm">
            Your account has no mobile number, so only your name and email address are shared.{' '}
            <Link href="/account" className="text-brand-strong underline">Add a mobile number</Link>
          </p>
        )}
        {consent ? (
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 size-4 accent-primary" />
            <span>{consent.replaceAll('{supplier_name}', supplierName)}</span>
          </label>
        ) : (
          <p role="alert" className="text-sm text-destructive">Sharing your contact is temporarily unavailable. Please try again later.</p>
        )}
        <FormAlert error={error} />
        <DialogFooter>
          <Button type="button" variant="outline" size="lg" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" size="lg" disabled={!agreed || !consent || pending} onClick={onConfirm}>
            {pending ? 'Sharing…' : accept ? 'Accept proposal' : 'Share my contact'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
