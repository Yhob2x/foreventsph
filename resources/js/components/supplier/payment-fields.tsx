import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { METHOD_LABEL, type CheckoutBody } from '@/lib/supplier/billing'

/** How to pay, and what the supplier paid with: the same for a plan and a featured week. */
export function PaymentFields({ instructions, method, onMethod, reference, onReference }: {
  instructions: string; method: CheckoutBody['method']; onMethod: (method: CheckoutBody['method']) => void; reference: string; onReference: (reference: string) => void
}) {
  const id = useId()
  return (
    <>
      <section aria-labelledby={`${id}-how`}>
        <h4 id={`${id}-how`} className="text-sm font-medium">How to pay</h4>
        <p className="mt-1 rounded-md bg-muted px-4 py-3 text-sm whitespace-pre-wrap break-words">{instructions}</p>
      </section>
      <fieldset className="grid gap-1">
        <legend className="mb-1 text-sm font-medium">You paid with</legend>
        {(['gcash_manual', 'bank_transfer_manual'] as const).map((value) => (
          <label key={value} className="flex min-h-11 items-center gap-3">
            <input type="radio" name={`${id}-method`} value={value} checked={method === value} onChange={() => onMethod(value)} className="size-5 accent-primary" />
            {METHOD_LABEL[value]}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-reference`}>Reference number</Label>
        <Input id={`${id}-reference`} required minLength={4} maxLength={100} autoComplete="off" value={reference} onChange={(e) => onReference(e.target.value)} />
        <p className="text-sm text-muted-foreground">From your GCash or bank receipt. Send the money first, then fill this in.</p>
      </div>
    </>
  )
}
