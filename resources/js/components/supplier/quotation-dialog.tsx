import { LabelText } from '@/components/ui/label-text'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { DownloadIcon, ShareIcon } from 'dafyn'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SkeletonPanel } from '@/components/skeletons'
import { ComesWithPro } from '@/components/supplier/comes-with-pro'
import { fieldClass } from '@/components/supplier/field-class'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { toApiError, type ApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount, peso } from '@/lib/format/price'
import { lineCents } from '@/lib/supplier/proposals'
import { exportQuotation, MAX_LINES, previewQuotation, quotationsKey, saveQuotation, startQuotation, type QuotationInput, type QuotationLine, type QuotationSource } from '@/lib/supplier/quotations'
import { canShareFiles, downloadBlob } from '@/lib/supplier/share-card'
import { confirmDiscard } from '@/lib/unsaved'

const blank = (): QuotationLine => ({ description: '', quantity: '1', unit_price: '' })
const EMPTY: QuotationInput = { customer_name: null, event_name: null, event_date: null, event_time: null, valid_until: null, inclusions: null, note: null, lines: [] }
const centsToPeso = (cents: number) => peso((cents / 100).toFixed(2)) ?? '₱0'
/** "18000.00" → "18000", so a box shows what a person would type. */
const tidy = (value: string) => value.replace(/\.00$/, '')
const label = 'grid gap-2 text-sm font-medium'

type Business = { id: string; slug: string }
type Props = {
  business: Business
  /** Start from an inquiry, an offer or a package. */
  from?: QuotationSource
  /** A saved quotation to change, or values to start from. Not together with `from`. */
  saved?: { id: string | null; input: QuotationInput; canUse: boolean }
  onClose: () => void
}

/** Opens the quotation form with what is already known (WP-4.8). */
export function MakeQuotation({ business, from, about, variant = 'outline' }: Pick<Props, 'business' | 'from'> & { /** Tells several of these buttons apart. */ about?: string; variant?: 'outline' | 'default' }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant={variant} className="h-11 px-4" aria-label={about ? `Make a quotation for ${about}` : undefined} onClick={() => setOpen(true)}>Make a quotation</Button>
      {open && <QuotationDialog business={business} from={from} onClose={() => setOpen(false)} />}
    </>
  )
}

export function QuotationDialog({ business, from, saved, onClose }: Props) {
  const [dirty, setDirty] = useState(false)
  // Asked again at every opening: the offer or inquiry may have changed.
  const start = useQuery({ queryKey: [...quotationsKey(business.id), 'start', from ?? null], queryFn: () => startQuotation(business.id, from ?? {}), enabled: !saved, gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false })
  const initial = saved ?? (start.data && { id: null, input: { ...EMPTY, ...start.data.input }, canUse: start.data.can_use })
  return (
    <Dialog open onOpenChange={(open) => { if (!open && (!dirty || confirmDiscard())) onClose() }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{saved?.id ? 'Quotation' : 'Make a quotation'}</DialogTitle>
          <DialogDescription>A picture with your logo and prices to send in a chat. It is not an invoice, and it does not replace an offer on foreventsPh.</DialogDescription>
        </DialogHeader>
        {initial ? <QuotationForm business={business} start={initial} onDirty={setDirty} />
          : start.isError ? <FormAlert error={toApiError(start.error)} onRetry={() => void start.refetch()} />
            : <SkeletonPanel label="Preparing your quotation…" lines={6} />}
      </DialogContent>
    </Dialog>
  )
}

/** Empty lines are left out, and amounts are sent as plain numbers. */
const clean = (form: QuotationInput): QuotationInput => ({ ...form, lines: form.lines.filter((line) => line.description.trim() || line.unit_price) })

function QuotationForm({ business, start, onDirty }: { business: Business; start: NonNullable<Props['saved']>; onDirty: (dirty: boolean) => void }) {
  const client = useQueryClient()
  const [form, setForm] = useState<QuotationInput>(() => ({
    ...start.input,
    lines: start.input.lines.length ? start.input.lines.map((line) => ({ ...line, quantity: tidy(line.quantity), unit_price: tidy(line.unit_price) })) : [blank()],
  }))
  const current = JSON.stringify(form)
  const [stored, setStored] = useState(() => ({ id: start.id, content: current }))
  const [busy, setBusy] = useState<'save' | 'preview' | 'download' | 'share' | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [note, setNote] = useState('')
  const [preview, setPreview] = useState<{ url: string; content: string } | null>(null)
  // A finished picture waiting for a second press: some browsers only share right after a tap.
  const [ready, setReady] = useState<{ file: File; content: string } | null>(null)
  const picture = useRef<HTMLDivElement>(null)
  const dirty = current !== stored.content
  useLeaveWarning(dirty)
  useEffect(() => onDirty(dirty), [dirty, onDirty])
  useEffect(() => (preview ? () => URL.revokeObjectURL(preview.url) : undefined), [preview])
  useEffect(() => { if (preview) picture.current?.scrollIntoView?.({ block: 'nearest' }) }, [preview])

  const change = (values: Partial<QuotationInput>) => setForm({ ...form, ...values })
  const setLine = (index: number, values: Partial<QuotationLine>) => change({ lines: form.lines.map((line, i) => (i === index ? { ...line, ...values } : line)) })
  const total = form.lines.reduce((sum, line) => sum + lineCents(line), 0)

  /** The id of the quotation as it is on screen now, saved first when needed. */
  async function savedId() {
    if (stored.id && !dirty) return stored.id
    const result = await saveQuotation(business.id, stored.id, clean(form))
    setStored({ id: result.id, content: current })
    void client.invalidateQueries({ queryKey: quotationsKey(business.id), exact: true })
    return result.id
  }

  /** One action at a time, with its result or error under the buttons. */
  async function act(kind: NonNullable<typeof busy>, work: () => Promise<string>) {
    setBusy(kind)
    setError(null)
    setNote('')
    try { setNote(await work()) } catch (failure) { setError(withFieldMessage(failure)) } finally { setBusy(null) }
  }
  const look = () => act('preview', async () => {
    const blob = await previewQuotation(business.id, clean(form))
    setPreview({ url: URL.createObjectURL(blob), content: current })
    return 'Preview ready.'
  })
  const save = () => act('save', async () => { await savedId(); return 'Saved. You find it under Inquiries, Quotations.' })
  const download = () => act('download', async () => {
    downloadBlob(await exportQuotation(business.id, await savedId()), `${business.slug}-quotation.png`)
    return 'Saved and downloaded.'
  })
  const share = () => act('share', async () => {
    const file = ready?.content === current ? ready.file : new File([await exportQuotation(business.id, await savedId())], `${business.slug}-quotation.png`, { type: 'image/png' })
    try {
      await navigator.share({ files: [file] })
      return ''
    } catch (failure) {
      const { name } = failure as Error
      if (name === 'AbortError') return '' // Closing the share sheet is not an error.
      if (name !== 'NotAllowedError') return 'Sharing did not work here. Download the picture instead.'
      setReady({ file, content: current })
      return 'Your picture is ready. Press Share again.'
    }
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!busy) void (start.canUse ? save() : look())
  }
  /** The other buttons need a complete form too. */
  const checked = (work: () => Promise<void>) => (event: { currentTarget: HTMLButtonElement }) => { if (event.currentTarget.form?.reportValidity()) void work() }
  const text = (key: 'customer_name' | 'event_name' | 'event_date' | 'event_time' | 'valid_until') => ({ value: form[key] ?? '', onChange: (event: { target: { value: string } }) => change({ [key]: event.target.value || null }) })

  return (
    <form aria-label="Quotation" className="grid min-w-0 gap-5" onSubmit={submit}>
      {/* First, so nobody fills in the form before learning it. */}
      {!start.canUse && <ComesWithPro businessId={business.id} text="Save and download come with Pro." />}
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={label}><LabelText>Customer name (optional)</LabelText><Input className="h-11 font-normal" maxLength={120} autoComplete="off" {...text('customer_name')} /></label>
        <label className={label}><LabelText>Event (optional)</LabelText><Input className="h-11 font-normal" maxLength={120} placeholder="For example: Wedding" {...text('event_name')} /></label>
        <label className={label}><LabelText>Event date (optional)</LabelText><Input type="date" className="h-11 font-normal" {...text('event_date')} /></label>
        <label className={label}><LabelText>Start time (optional)</LabelText><Input type="time" className="h-11 font-normal" {...text('event_time')} /></label>
        <label className={label}><LabelText>Valid until (optional)</LabelText><Input type="date" className="h-11 font-normal" {...text('valid_until')} /></label>
      </div>

      <fieldset className="grid min-w-0 gap-3">
        <legend className="mb-2 text-sm font-medium">What you offer</legend>
        {form.lines.map((line, i) => (
          <div key={i} role="group" aria-label={`Line ${i + 1}`} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 rounded-lg border border-border p-4 sm:grid-cols-[minmax(0,1fr)_5rem_8rem]">
            <label className="col-span-2 grid gap-2 text-sm font-medium sm:col-span-1">Description
              <Input className="h-11 font-normal" required maxLength={500} value={line.description} onChange={(event) => setLine(i, { description: event.target.value })} />
            </label>
            <label className="grid gap-2 text-sm font-medium">Quantity
              <Input className="h-11 font-normal" required inputMode="decimal" pattern={AMOUNT_PATTERN} title="Enter a number only, for example 100" value={line.quantity} onChange={(event) => setLine(i, { quantity: cleanAmount(event.target.value) ?? '' })} />
            </label>
            <label className="grid gap-2 text-sm font-medium">Price each (₱)
              <Input className="h-11 font-normal" required inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={line.unit_price} onChange={(event) => setLine(i, { unit_price: cleanAmount(event.target.value) ?? '' })} />
            </label>
            <div className="col-span-full flex min-h-6 items-center justify-between gap-2 text-sm">
              <span className="tabular-nums">{centsToPeso(lineCents(line))}</span>
              {form.lines.length > 1 && <button type="button" className="min-h-11 px-2 text-sm underline" aria-label={`Remove line ${i + 1}`} onClick={() => change({ lines: form.lines.filter((_, j) => j !== i) })}>Remove</button>}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {form.lines.length < MAX_LINES ? <Button type="button" variant="outline" className="h-11" onClick={() => change({ lines: [...form.lines, blank()] })}>Add a line</Button>
            : <span className="text-sm text-muted-foreground">A quotation has up to {MAX_LINES} lines.</span>}
          <p className="text-base font-semibold tabular-nums">Total <span aria-label="Quotation total">{centsToPeso(total)}</span></p>
        </div>
      </fieldset>

      <label className={label}><LabelText>What is included (optional)</LabelText>
        <textarea rows={3} maxLength={1000} className={`py-2 font-normal ${fieldClass}`} value={form.inclusions ?? ''} onChange={(event) => change({ inclusions: event.target.value || null })} />
      </label>
      <label className={label}><LabelText>Note (optional)</LabelText>
        <textarea rows={2} maxLength={500} placeholder="For example: a deposit holds the date" className={`py-2 font-normal ${fieldClass}`} value={form.note ?? ''} onChange={(event) => change({ note: event.target.value || null })} />
      </label>

      <div ref={picture} className="grid gap-2 empty:hidden">
        {preview && (
          <>
            <img src={preview.url} alt="Preview of your quotation" className="w-full rounded-md border border-border" />
            {preview.content !== current && <p className="text-sm text-muted-foreground">You changed something after this preview.</p>}
          </>
        )}
      </div>

      {error && <FormAlert error={error} />}
      {/* Always in the page, so screen readers announce the text when it changes. */}
      <p role="status" className="text-sm font-medium empty:hidden">{note}</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" size="lg" variant={start.canUse ? 'outline' : 'default'} disabled={!!busy} onClick={checked(look)}>{busy === 'preview' ? 'Drawing…' : preview ? 'Update preview' : 'See a preview'}</Button>
        {start.canUse && (
          <>
            <Button type="submit" size="lg" variant="outline" disabled={!!busy || (!!stored.id && !dirty)}>{busy === 'save' ? 'Saving…' : stored.id && !dirty ? 'Saved' : 'Save'}</Button>
            {canShareFiles() && <Button type="button" size="lg" variant="outline" disabled={!!busy} onClick={checked(share)}><ShareIcon aria-hidden="true" /> {busy === 'share' ? 'Preparing…' : 'Share'}</Button>}
            <Button type="button" size="lg" disabled={!!busy} onClick={checked(download)}><DownloadIcon aria-hidden="true" /> {busy === 'download' ? 'Preparing…' : 'Download'}</Button>
          </>
        )}
      </div>
    </form>
  )
}
