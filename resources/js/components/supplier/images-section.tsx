import { useMutation } from '@tanstack/react-query'
import { ImagePlusIcon } from 'dafyn'
import { useState, type ChangeEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { StepNav, type FormStep } from '@/components/supplier/step-nav'
import { buttonVariants } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useBusinessSaved } from '@/hooks/use-business'
import { useReportUnsaved } from '@/hooks/use-leave-warning'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { uploadBusinessImage, type Business } from '@/lib/supplier/api'
import { canUploadImage, IMAGE_ACCEPT, imagesNotAdded, prepareImage } from '@/lib/supplier/prepare-image'
import { cn } from '@/lib/utils'

type Kind = 'logo' | 'cover'
const LABELS: Record<Kind, { title: string; hint: string }> = {
  logo: { title: 'Profile picture', hint: 'Your logo or a photo of you. Square works best.' },
  cover: { title: 'Cover photo', hint: 'Wide photo shown at the top of your profile.' },
}

/** Added, though the server may still be preparing it. */
export const hasImage = (image: Business['logo']) => !!image && image.processing_status !== 'failed'

function status(image: Business['logo'], justUploaded: boolean): string {
  if (!image) return 'Not added yet.'
  if (image.processing_status === 'failed') return 'This image could not be processed. Upload another one.'
  if (image.processing_status !== 'ready') return 'Uploaded. Processing, it appears here in a few seconds.'
  return justUploaded ? 'Uploaded. It now shows on your profile.' : ''
}

/** Profile picture (the logo) and cover photo (M09). Each upload replaces the previous image. `step`: inside the Go live card, which needs both. */
export function ImagesSection({ business, step }: { business: Business; step?: FormStep }) {
  const saved = useBusinessSaved()
  const [rightsAttested, setRightsAttested] = useState(false)
  const [refused, setRefused] = useState<File | null>(null)
  /** Chosen before the permission was confirmed; ticking the box sends them. */
  const [waiting, setWaiting] = useState<Partial<Record<Kind, File>>>({})
  const [short, setShort] = useState(false)
  const [uploaded, setUploaded] = useState<Kind[]>([])
  const mutation = useMutation({
    mutationFn: async ({ kind, file }: { kind: Kind; file: File }) => uploadBusinessImage(business.id, kind, await prepareImage(file), true),
    onSuccess: (updated, { kind }) => { setUploaded((list) => [...list, kind]); saved(updated) },
  })

  // Leaving the step would lose sight of the upload.
  useReportUnsaved(!!step && (mutation.isPending || !!waiting.logo || !!waiting.cover))
  const missing = (['logo', 'cover'] as const).filter((kind) => !hasImage(business[kind]))

  const choose = (kind: Kind) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    mutation.reset()
    setRefused(canUploadImage(file) ? null : file)
    if (!canUploadImage(file)) return
    if (rightsAttested) mutation.mutate({ kind, file })
    else setWaiting((files) => ({ ...files, [kind]: file }))
  }

  const confirmRights = async (checked: boolean) => {
    setRightsAttested(checked)
    if (!checked) return
    setWaiting({})
    // One after the other: each answer is the whole business, so an older one must not come last. A failure shows above.
    for (const kind of ['logo', 'cover'] as const) {
      const file = waiting[kind]
      if (file) await mutation.mutateAsync({ kind, file }).catch(() => setWaiting((files) => ({ ...files, [kind]: file })))
    }
  }

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">JPEG, PNG, WebP or HEIC, up to 50 MB. We compress it automatically. Uploading a new image replaces the old one.</p>
      <FormAlert error={mutation.isError ? withFieldMessage(mutation.error) : null} />
      {refused && <p role="alert" className="mb-3 text-sm text-destructive">{imagesNotAdded([refused])}</p>}
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={rightsAttested} disabled={mutation.isPending} onChange={(event) => void confirmRights(event.target.checked)} className="size-5 shrink-0 accent-primary" />
        <span>I own these images or have permission to use them.</span>
      </label>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        {(['logo', 'cover'] as const).map((kind) => {
          const image = business[kind]
          return (
            <div key={kind}>
              <Label htmlFor={`business-${kind}`}>{LABELS[kind].title}</Label>
              <p className="mt-1 text-sm text-muted-foreground">{LABELS[kind].hint}</p>
              <div className={cn('mt-3 flex h-32 items-center justify-center overflow-hidden border border-border bg-muted text-muted-foreground', kind === 'logo' ? 'w-32 rounded-full' : 'rounded-lg')}>
                {image?.url ? <img src={image.url} alt="" className="size-full object-cover" /> : <ImagePlusIcon aria-hidden="true" className="size-6" />}
              </div>
              {/* The real file input lies invisibly over the button, as in PhotoDrop. */}
              <div className={cn(buttonVariants({ variant: 'outline' }), 'relative mt-3 h-11 has-focus-visible:ring-3 has-focus-visible:ring-ring/50', mutation.isPending && 'opacity-50')}>
                <span aria-hidden="true">{hasImage(image) ? 'Change photo' : 'Choose photo'}</span>
                <input id={`business-${kind}`} type="file" title="" accept={IMAGE_ACCEPT} disabled={mutation.isPending} onChange={choose(kind)}
                  className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:pointer-events-none" />
              </div>
              {waiting[kind]
                ? <p role="alert" className="mt-3 text-sm break-words text-destructive">{waiting[kind].name} is not uploaded yet. Tick the box above to upload it.</p>
                : status(image, uploaded.includes(kind)) && <p role="status" aria-live="polite" className={`mt-3 text-sm ${image?.processing_status === 'ready' ? 'font-medium text-success' : 'text-muted-foreground'}`}>{status(image, uploaded.includes(kind))}</p>}
            </div>
          )
        })}
      </div>
      {mutation.isPending && <p role="status" aria-live="polite" className="mt-4 text-sm text-muted-foreground">Uploading {LABELS[mutation.variables.kind].title.toLowerCase()}…</p>}
      {short && missing.length > 0 && <p role="alert" className="mt-4 text-sm text-destructive">Add your {missing.map((kind) => LABELS[kind].title.toLowerCase()).join(' and ')} to go on.</p>}
      {step && <div className="mt-5"><StepNav back={step.back} pending={mutation.isPending} pendingLabel="Uploading…" onNext={() => { if (missing.length > 0) setShort(true); else step.next() }} /></div>}
    </div>
  )
}
