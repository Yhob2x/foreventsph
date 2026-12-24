import { useMutation, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BlobImage } from '@/components/admin/promo-picture'
import { FormAlert } from '@/components/auth/form-alert'
import { Loading, SkeletonImage } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { adminPromoKey, getPromoArtwork, removePromoFile, uploadPromoFile, type AdminPromoTemplate, type PromoFile } from '@/lib/admin/promo-api'

type Props = { template: AdminPromoTemplate; onChanged: (template: AdminPromoTemplate) => void }

function FileSlot({ template, file, label, hint, present, picture, onChanged }: Props & { file: PromoFile; label: string; hint: string; present: boolean; picture: ReactNode }) {
  const change = useMutation({
    mutationFn: (image: File | null) => (image ? uploadPromoFile(template.id, file, image) : removePromoFile(template.id, file)),
    onSuccess: onChanged,
  })
  const id = `promo-${file}`
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">{hint}</p>
      {picture}
      {/* Cleared after each choice, so the same file can be chosen again. */}
      <Input
        id={id} type="file" accept="image/jpeg,image/png,image/webp" aria-describedby={`${id}-hint`} disabled={change.isPending}
        onChange={(event) => { const image = event.target.files?.[0]; event.target.value = ''; if (image) change.mutate(image) }}
      />
      <p role="status" className={change.isPending ? 'text-sm text-muted-foreground' : 'sr-only'}>{change.isPending ? 'Saving…' : change.isSuccess ? 'Saved.' : ''}</p>
      {change.isError && <FormAlert error={withFieldMessage(change.error)} />}
      {present && (
        <Button type="button" variant="outline" className="h-11 justify-self-start" disabled={change.isPending} onClick={() => change.mutate(null)}>
          Remove {label.toLowerCase()}
        </Button>
      )}
    </div>
  )
}

/** Uploaded pictures of a saved template. They are saved at once, apart from the form. */
export function PromoFiles({ template, onChanged }: Props) {
  const artwork = useQuery({
    // The preview address changes with every new file.
    queryKey: [...adminPromoKey, 'artwork', template.id, template.preview_url], queryFn: () => getPromoArtwork(template.id), enabled: template.has_artwork,
  })
  const frame = 'max-h-40 w-auto max-w-full rounded-lg border border-border'
  return (
    <fieldset className="grid min-w-0 gap-4">
      <legend className="mb-2 font-semibold">Pictures</legend>
      <p className="text-sm text-muted-foreground">JPG, PNG or WebP, up to 8 MB. Uploads are saved straight away.</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <FileSlot
          template={template} onChanged={onChanged} file="preview-image" label="Library picture" present={template.has_custom_preview}
          hint={template.has_custom_preview ? 'Your upload is shown in the library.' : 'Drawn from the settings unless you upload one.'}
          picture={<img src={template.preview_url} alt="Current library picture" loading="lazy" className={frame} />}
        />
        <FileSlot
          template={template} onChanged={onChanged} file="artwork" label="Artwork" present={template.has_artwork}
          hint="Background picture for layouts that use one. Suppliers never get the file."
          picture={template.has_artwork
            ? artwork.data ? <BlobImage blob={artwork.data} alt="Current artwork" className={frame} />
              : artwork.isError ? <p className="text-sm text-muted-foreground">The artwork could not be loaded.</p>
                : <Loading label="Loading artwork…"><SkeletonImage className="h-40 w-auto rounded-lg" /></Loading>
            : <p className="text-sm text-muted-foreground">No artwork.</p>}
        />
      </div>
    </fieldset>
  )
}
