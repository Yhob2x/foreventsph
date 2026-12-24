import { useMutation } from '@tanstack/react-query'
import { useState, type ChangeEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { SectionCard } from '@/components/supplier/section-card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useBusinessSaved } from '@/hooks/use-business'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { uploadBusinessImage, type Business } from '@/lib/supplier/api'
import { canUploadImage, IMAGE_ACCEPT, imagesNotAdded, prepareImage } from '@/lib/supplier/prepare-image'

type Kind = 'logo' | 'cover'
const LABELS: Record<Kind, { title: string; hint: string }> = {
  logo: { title: 'Logo', hint: 'Square works best.' },
  cover: { title: 'Cover photo', hint: 'Wide photo shown at the top of your profile.' },
}

function status(image: Business['logo'], justUploaded: boolean): string {
  if (!image) return 'Not added yet.'
  if (image.processing_status === 'failed') return 'This image could not be processed. Upload another one.'
  if (image.processing_status !== 'ready') return 'Uploaded. Processing, it appears here in a few seconds.'
  return justUploaded ? 'Uploaded. It now shows on your profile.' : ''
}

/** Logo and cover photo (M09). Each upload replaces the previous image. */
export function ImagesSection({ business }: { business: Business }) {
  const saved = useBusinessSaved()
  const [rightsAttested, setRightsAttested] = useState(false)
  const [refused, setRefused] = useState<File | null>(null)
  const [uploaded, setUploaded] = useState<Kind[]>([])
  const mutation = useMutation({
    mutationFn: async ({ kind, file }: { kind: Kind; file: File }) => uploadBusinessImage(business.id, kind, await prepareImage(file), rightsAttested),
    onSuccess: (updated, { kind }) => { setUploaded((list) => [...list, kind]); saved(updated) },
  })

  const choose = (kind: Kind) => (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    mutation.reset()
    setRefused(canUploadImage(file) ? null : file)
    if (canUploadImage(file)) mutation.mutate({ kind, file })
  }

  return (
    <SectionCard id="images" title="Logo and cover photo" description="JPEG, PNG, WebP or HEIC, up to 50 MB. We compress it automatically. Uploading a new image replaces the old one.">
      <FormAlert error={mutation.isError ? withFieldMessage(mutation.error) : null} />
      {refused && <p role="alert" className="mb-3 text-sm text-destructive">{imagesNotAdded([refused])}</p>}
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" checked={rightsAttested} onChange={(event) => setRightsAttested(event.target.checked)} className="mt-1 size-4" />
        <span>I own these images or have permission to use them.</span>
      </label>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        {(['logo', 'cover'] as const).map((kind) => {
          const image = business[kind]
          return (
            <div key={kind}>
              <Label htmlFor={`business-${kind}`}>{LABELS[kind].title}</Label>
              <p className="mt-1 text-sm text-muted-foreground">{LABELS[kind].hint}</p>
              {image?.url && <img src={image.url} alt="" className={`mt-3 rounded-lg border border-border object-cover ${kind === 'logo' ? 'size-24' : 'aspect-[16/6] w-full'}`} />}
              {status(image, uploaded.includes(kind)) && <p role="status" aria-live="polite" className={`mt-3 text-sm ${image?.processing_status === 'ready' ? 'font-medium text-success' : 'text-muted-foreground'}`}>{status(image, uploaded.includes(kind))}</p>}
              <Input id={`business-${kind}`} type="file" accept={IMAGE_ACCEPT} className="mt-3"
                disabled={!rightsAttested || mutation.isPending} onChange={choose(kind)} />
            </div>
          )
        })}
      </div>
      {mutation.isPending && <p role="status" aria-live="polite" className="mt-4 text-sm text-muted-foreground">Uploading {LABELS[mutation.variables.kind].title.toLowerCase()}…</p>}
    </SectionCard>
  )
}
