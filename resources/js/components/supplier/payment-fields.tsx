import { DownloadIcon, UploadIcon } from 'dafyn'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PAYMENT_PICTURE_ACCEPT, pesoExact } from '@/lib/supplier/billing'

const MAX_BYTES = 10 * 1024 * 1024

/** Pay with the QR picture, then attach the receipt (WP-4.10): the same for a plan and a featured week. */
export function PaymentFields({ amount, instructions, qr, receipt, onReceipt, reference, onReference }: {
  amount: string | number; instructions: string; /** Address of the QR picture; null shows the instructions only. */ qr: string | null
  receipt: File | null; onReceipt: (receipt: File | null) => void; reference: string; onReference: (reference: string) => void
}) {
  const id = useId()
  const [tooBig, setTooBig] = useState(false)
  const choose = (file: File | undefined) => {
    if (!file) return // The chooser was closed: the receipt chosen before stays.
    setTooBig(file.size > MAX_BYTES)
    onReceipt(file.size > MAX_BYTES ? null : file)
  }
  const price = <span className="font-semibold tabular-nums">{pesoExact(amount)}</span>
  return (
    <>
      <section aria-labelledby={`${id}-how`} className="grid gap-3">
        <h4 id={`${id}-how`} className="font-semibold">1. Pay {pesoExact(amount)}{qr && ' with this QR code'}</h4>
        {qr && (
          <div className="grid items-start gap-4 sm:grid-cols-[16rem_1fr]">
            <img src={qr} alt="QR code to pay foreventsPh" className="mx-auto w-64 rounded-lg border border-border" />
            <div className="grid gap-3 text-sm">
              <ol className="grid list-decimal gap-2 pl-5">
                <li>Open GCash, Maya or your bank app and choose Scan QR.</li>
                <li>Scan this code. On the same phone, save the picture and upload it in the app.</li>
                <li>Send exactly {price}.</li>
                <li>Take a screenshot of the receipt.</li>
              </ol>
              <Button asChild variant="outline" size="lg" className="justify-self-start"><a href={qr} download="foreventsPh-payment-qr"><DownloadIcon aria-hidden="true" /> Save QR picture</a></Button>
            </div>
          </div>
        )}
        <p className="rounded-md bg-muted px-4 py-3 text-sm whitespace-pre-wrap break-words">{instructions}</p>
      </section>
      <section aria-labelledby={`${id}-paid`} className="grid gap-4">
        <h4 id={`${id}-paid`} className="font-semibold">2. Already paid? Attach your receipt</h4>
        <div className="grid gap-2">
          <p role="status" className="text-sm font-medium break-all empty:hidden">{receipt?.name}</p>
          {/* The input stays reachable by keyboard; its label is the button. */}
          <div className="relative">
            <input id={`${id}-receipt`} type="file" accept={PAYMENT_PICTURE_ACCEPT} aria-describedby={`${id}-receipt-hint`} className="peer sr-only" onChange={(event) => { choose(event.target.files?.[0]); event.target.value = '' }} />
            <Button asChild variant="outline" size="lg" className="cursor-pointer peer-focus-visible:ring-3 peer-focus-visible:ring-ring">
              <label htmlFor={`${id}-receipt`}><UploadIcon aria-hidden="true" /> {receipt ? 'Change receipt' : 'Attach receipt'}</label>
            </Button>
          </div>
          <p id={`${id}-receipt-hint`} className="text-sm text-muted-foreground">Required. A JPG, PNG or WebP picture, up to 10 MB. Only you and foreventsPh can see it.</p>
          <p role="alert" className="text-sm font-medium text-destructive empty:hidden">{tooBig && 'This picture is larger than 10 MB. Choose a smaller one.'}</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${id}-reference`}>Reference number (optional)</Label>
          <Input id={`${id}-reference`} minLength={4} maxLength={100} autoComplete="off" aria-describedby={`${id}-reference-hint`} value={reference} onChange={(event) => onReference(event.target.value)} />
          <p id={`${id}-reference-hint`} className="text-sm text-muted-foreground">It is on your receipt, and helps us find your payment faster.</p>
        </div>
      </section>
    </>
  )
}
