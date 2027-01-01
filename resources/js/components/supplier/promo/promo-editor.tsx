import { Link } from '@inertiajs/react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftIcon, CheckIcon, DownloadIcon, PlusIcon, ShareIcon, TrashIcon } from 'dafyn'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { fieldClass } from '@/components/supplier/field-class'
import { DeleteDesignDialog, LockedNote } from '@/components/supplier/promo/design-list'
import { PromoCaption } from '@/components/supplier/promo/promo-caption'
import { PromoDiscount } from '@/components/supplier/promo/promo-discount'
import { PremiumPanel } from '@/components/supplier/promo/premium'
import { PromoPreview, ShapePicker } from '@/components/supplier/promo/promo-preview'
import { Loading, SkeletonImage, SkeletonText } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { toApiError, type ApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { supplierShareUrl } from '@/lib/public/share'
import {
  buildCaption, cleanContent, createDesign, designPreviewUrl, exportDesign, getDesign, getTemplate, promoKeys, ratioOf, updateDesign,
  type GoTo, type PromoContent, type PromoDesign, type PromoFormat, type PromoRatioKey, type PromoStudio, type PromoTemplate,
} from '@/lib/supplier/promo-api'
import { canShareFiles, downloadBlob } from '@/lib/supplier/share-card'
import { confirmDiscard } from '@/lib/unsaved'
import { cn } from '@/lib/utils'

const TEXTS = [
  { key: 'headline', label: 'Headline' },
  { key: 'subline', label: 'Short line' },
  { key: 'body', label: 'Text' },
  { key: 'price', label: 'Price' },
  { key: 'cta', label: 'Button text' },
] as const
type TextField = (typeof TEXTS)[number]['key']

const ACCENTS = [
  { value: null, name: 'Same as the colors above' },
  { value: '#0057FF', name: 'Blue' },
  { value: '#0F6E73', name: 'Teal' },
  { value: '#2F6B3B', name: 'Green' },
  { value: '#9A6B12', name: 'Gold' },
  { value: '#B4532A', name: 'Terracotta' },
  { value: '#C23B6B', name: 'Rose' },
  { value: '#8E1F3B', name: 'Burgundy' },
  { value: '#6B2E7A', name: 'Plum' },
]


type EditorProps = { businessId: string; slug: string; studio: PromoStudio; go: GoTo }

/** Loads what is edited: a template with starting content, or a saved design. */
export function PromoEditor({ designId, templateId, shape, ...props }: EditorProps & { designId: string | null; templateId: string | null; shape: string | null }) {
  const { businessId, studio, go } = props
  // The first save moves the URL to the new design; the open form and its unsaved typing stay as they are.
  const [created, setCreated] = useState<{ design: string; template: string } | null>(null)
  const startFrom = designId ? (created?.design === designId ? created.template : null) : templateId
  const template = useQuery({
    queryKey: promoKeys.template(businessId, startFrom ?? ''), queryFn: () => getTemplate(businessId, startFrom!), enabled: !!startFrom,
    staleTime: 0, refetchOnReconnect: false,
  })
  // Not kept after closing, so a design always opens with its latest saved content.
  const design = useQuery({
    queryKey: promoKeys.design(businessId, designId ?? ''), queryFn: () => getDesign(businessId, designId!), enabled: !!designId && !startFrom,
    gcTime: 0, staleTime: Infinity, refetchOnReconnect: false,
  })
  const [deleting, setDeleting] = useState(false)
  const source = startFrom ? template : design
  const back = (label: string, onClick: () => void) => (
    <Button type="button" variant="ghost" size="lg" className="-ml-3 px-3" onClick={onClick}><ArrowLeftIcon aria-hidden="true" /> {label}</Button>
  )
  const toDesigns = () => go({ view: 'designs' })

  if (!source.data) {
    return (
      <div className="grid justify-items-start gap-4">
        {designId ? back('My designs', toDesigns) : back('Templates', () => go({}))}
        {source.isError ? <FormAlert error={toApiError(source.error)} onRetry={() => void source.refetch()} /> : <div className="w-full"><Loading label="Opening the editor…" className="grid gap-6 xl:grid-cols-2"><SkeletonImage className="aspect-square rounded-lg" /><SkeletonText lines={8} className="content-start gap-4" /></Loading></div>}
      </div>
    )
  }

  if (startFrom && template.data) {
    if (!template.data.allowed) {
      return <div className="grid max-w-xl justify-items-start gap-4">{back('Templates', () => go({}))}<PremiumPanel businessId={businessId} templateId={startFrom} access={studio.access} /></div>
    }
    return (
      <EditorForm {...props} key={startFrom} template={template.data} design={null} start={{ name: template.data.name, ratio: ratioOf(template.data, shape).key, content: template.data.defaults }}
        onCreated={(saved) => {
          // Only while this new design is still open: the supplier may have left during the save.
          if (!new URLSearchParams(window.location.search).has('new')) return
          setCreated({ design: saved.id, template: startFrom })
          go({ design: saved.id }, { replace: true })
        }} />
    )
  }

  const saved = design.data!
  if (!saved.locked) return <EditorForm {...props} key={saved.id} template={saved.template} design={saved.id} start={saved} />

  const ratio = ratioOf(saved.template, saved.ratio)
  return (
    <div className="grid gap-4">
      <div>{back('My designs', toDesigns)}</div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <img src={designPreviewUrl(businessId, saved)} width={ratio.width} height={ratio.height} alt={`Preview of ${saved.name}`} className="h-auto w-full rounded-lg border border-border bg-muted" />
        <div className="grid min-w-0 grid-cols-1 content-start gap-4">
          <h3 className="text-xl font-semibold break-words">{saved.name}</h3>
          <LockedNote />
          <PremiumPanel businessId={businessId} templateId={saved.template.id} access={studio.access} />
          <Button type="button" variant="destructive" size="lg" className="justify-self-start" onClick={() => setDeleting(true)}>Delete design</Button>
        </div>
      </div>
      {deleting && <DeleteDesignDialog businessId={businessId} design={saved} onClose={() => setDeleting(false)} onDeleted={toDesigns} />}
    </div>
  )
}

type Draft = { name: string; ratio: PromoRatioKey; content: PromoContent }
const snapshot = ({ name, ratio, content }: Draft) => JSON.stringify([name.trim(), ratio, cleanContent(content)])

function EditorForm({ businessId, slug, studio, go, template, design, start, onCreated }: EditorProps & {
  template: PromoTemplate; /** Id of the saved design, null for a new one. */ design: string | null; start: Draft; onCreated?: (design: PromoDesign) => void
}) {
  const client = useQueryClient()
  const { limits, profile } = studio
  const id = useId()
  const [draft, setDraft] = useState<Draft>(() => ({
    // An admin may have taken away the shape or places for photos, and a photo may be hidden or deleted since the last save.
    name: start.name, ratio: ratioOf(template, start.ratio).key,
    content: { ...start.content, photos: start.content.photos.filter((photo) => studio.photos.some((item) => item.id === photo)).slice(0, template.editable.photos) },
  }))
  const [saved, setSaved] = useState(() => ({ id: design, content: snapshot({ ...draft, ratio: start.ratio }) }))
  const [busy, setBusy] = useState<'save' | PromoFormat | 'share' | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [note, setNote] = useState('')
  const [offer, setOffer] = useState('')
  // A finished picture waiting for a second press: some browsers only share right after a tap.
  const [ready, setReady] = useState<{ file: File; content: string } | null>(null)
  const current = snapshot(draft)
  const dirty = current !== saved.content
  useLeaveWarning(dirty)

  const { content } = draft
  const change = (changes: Partial<PromoContent>) => setDraft((all) => ({ ...all, content: { ...all.content, ...changes } }))
  const ratio = ratioOf(template, draft.ratio)
  const can = (field: TextField | 'details') => template.editable.fields.includes(field)
  const maxPhotos = template.editable.photos
  const tooLong = TEXTS.some(({ key }) => can(key) && (content[key]?.length ?? 0) > limits[key]) || content.details.some((line) => line.length > limits.detail_length)

  /** The id of the design as it is on screen now, saved first when needed. */
  async function savedId() {
    if (saved.id && !dirty) return saved.id
    const input = { name: draft.name.trim() || template.name, ratio: draft.ratio, content: cleanContent(content) }
    const result = saved.id ? await updateDesign(businessId, saved.id, input) : await createDesign(businessId, { template: template.id, ...input })
    setSaved({ id: result.id, content: current })
    void client.invalidateQueries({ queryKey: promoKeys.designs(businessId) })
    if (!saved.id) onCreated?.(result)
    return result.id
  }

  /** One action at a time, with its result or error under the buttons. */
  async function act(kind: NonNullable<typeof busy>, work: () => Promise<string>) {
    setBusy(kind)
    setError(null)
    setNote('')
    try {
      setNote(await work())
    } catch (failure) {
      setError(withFieldMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const download = (format: PromoFormat) => act(format, async () => {
    downloadBlob(await exportDesign(businessId, await savedId(), format), `${slug}-${draft.ratio}.${format}`)
    return 'Design saved and picture downloaded.'
  })

  const share = () => act('share', async () => {
    let file = ready?.content === current ? ready.file : null
    if (!file) {
      const format = template.formats.includes('jpg') ? 'jpg' : 'png'
      const picture = await exportDesign(businessId, await savedId(), format)
      file = new File([picture], `${slug}-${draft.ratio}.${format}`, { type: format === 'png' ? 'image/png' : 'image/jpeg' })
    }
    try {
      await navigator.share({ files: [file] })
      setReady(null)
      return ''
    } catch (failure) {
      const { name } = failure as Error
      if (name === 'AbortError') return '' // Closing the share sheet is not an error.
      if (name !== 'NotAllowedError') return 'Sharing did not work here. Download the picture instead.'
      setReady({ file, content: current })
      return 'Your picture is ready. Press Share again.'
    }
  })

  function fill() {
    const chosen = studio.offers.find((item) => `${item.type}-${item.id}` === offer)
    if (!chosen) return
    // Every text the offer owns is replaced, also with nothing, so no price of another offer stays behind.
    const fields = (['headline', 'subline', 'body', 'price', 'details'] as const).filter(can)
    change(Object.fromEntries(fields.map((field) => [field, chosen.content[field]])))
    setNote(`Filled in from ${chosen.name}.`)
  }

  const lines = useRef<HTMLUListElement>(null)
  const addLine = useRef<HTMLButtonElement>(null)
  const focusNew = useRef(false)
  useEffect(() => {
    if (!focusNew.current) return
    focusNew.current = false
    lines.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus()
  }, [content.details.length])

  function togglePhoto(photo: string) {
    if (content.photos.includes(photo)) change({ photos: content.photos.filter((item) => item !== photo) })
    else if (maxPhotos === 1) change({ photos: [photo] })
    else if (content.photos.length < maxPhotos) change({ photos: [...content.photos, photo] })
  }

  const leave = () => {
    if (!dirty || confirmDiscard()) go(saved.id ? { view: 'designs' } : {})
  }

  return (
    <div>
      <Button type="button" variant="ghost" size="lg" className="-ml-3 px-3" onClick={leave}><ArrowLeftIcon aria-hidden="true" /> {saved.id ? 'My designs' : 'Templates'}</Button>

      {/* Not a grid on phones: a sticky grid item would scroll away with its own row. */}
      <div className="mt-2 xl:grid xl:grid-cols-2 xl:gap-8">
        <div className="sticky top-(--header-height) z-10 bg-background py-3 xl:self-start">
          <PromoPreview businessId={businessId} templateId={template.id} ratio={ratio} content={content} alt={`Preview of ${draft.name.trim() || template.name}`} className="max-h-[28dvh] xl:max-h-[calc(100dvh-8rem)]" />
        </div>

        <div className="mt-4 grid min-w-0 gap-6 [&_input]:scroll-mt-[45dvh] [&_input]:scroll-mb-24 [&_textarea]:scroll-mt-[45dvh] [&_textarea]:scroll-mb-24 xl:mt-3">
          <h3 className="text-lg font-semibold">Edit “{template.name}”</h3>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-name`}>Design name</Label>
            <Input id={`${id}-name`} maxLength={100} value={draft.name} aria-describedby={`${id}-name-hint`} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            <p id={`${id}-name-hint`} className="text-xs text-muted-foreground">Only you see this name.</p>
          </div>
          <ShapePicker ratios={template.ratios} value={ratio} onChange={(next) => setDraft({ ...draft, ratio: next.key })} />

          {studio.offers.length > 0 && (
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-offer`}>Fill from a service or package</Label>
              <div className="flex gap-2">
                <select id={`${id}-offer`} value={offer} onChange={(event) => setOffer(event.target.value)} className={cn(fieldClass, 'h-11 flex-1')}>
                  <option value="">Choose one</option>
                  {studio.offers.map((item) => <option key={`${item.type}-${item.id}`} value={`${item.type}-${item.id}`}>{item.name} ({item.type})</option>)}
                </select>
                <Button type="button" variant="outline" size="lg" disabled={!offer} onClick={fill}>Fill in</Button>
              </div>
              <p className="text-xs text-muted-foreground">Replaces the texts below.</p>
            </div>
          )}

          {can('headline') && can('subline') && (
            <PromoDiscount hasPrice={can('price')} onAdd={(texts) => {
              change(texts)
              setNote('Discount added to the texts.')
            }} />
          )}

          {TEXTS.filter(({ key }) => can(key)).map(({ key, label }) => (
            <Field key={key} id={`${id}-${key}`} label={label} length={content[key]?.length ?? 0} max={limits[key]}>
              {(field) => key === 'body' || key === 'subline'
                ? <textarea {...field} rows={key === 'body' ? 4 : 2} value={content[key] ?? ''} onChange={(event) => change({ [key]: event.target.value })} className={cn(fieldClass, 'py-2')} />
                : <Input {...field} value={content[key] ?? ''} onChange={(event) => change({ [key]: event.target.value })} />}
            </Field>
          ))}

          {can('details') && (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-medium">Inclusions ({content.details.length} of {limits.details})</legend>
              <ul ref={lines} className="grid gap-2">
                {content.details.map((line, index) => (
                  <li key={index} className="flex gap-2">
                    <Input aria-label={`Inclusion ${index + 1}`} aria-invalid={line.length > limits.detail_length || undefined} maxLength={limits.detail_length} value={line} onChange={(event) => change({ details: content.details.map((item, at) => (at === index ? event.target.value : item)) })} />
                    <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove inclusion ${index + 1}`} onClick={() => {
                      change({ details: content.details.filter((_, at) => at !== index) })
                      addLine.current?.focus()
                    }}><TrashIcon aria-hidden="true" /></Button>
                  </li>
                ))}
              </ul>
              {/* aria-disabled keeps the button focusable when the last line was added. */}
              <Button ref={addLine} type="button" variant="outline" size="lg" className="mt-2 aria-disabled:opacity-50" aria-disabled={content.details.length >= limits.details || undefined} onClick={() => {
                if (content.details.length >= limits.details) return
                focusNew.current = true
                change({ details: [...content.details, ''] })
              }}><PlusIcon aria-hidden="true" /> Add inclusion</Button>
            </fieldset>
          )}

          {maxPhotos > 0 && (
            <fieldset className="min-w-0">
              <legend className="mb-1 text-sm font-medium">Photos ({content.photos.length} of {maxPhotos})</legend>
              {studio.photos.length === 0 ? (
                <p className="text-sm text-muted-foreground">You have no public photos yet. <Link href={`/supplier/${slug}/photos`} className="text-brand-strong underline">Add photos</Link></p>
              ) : (
                <>
                  <p className="mb-2 text-xs text-muted-foreground">{maxPhotos === 1 ? 'Choose the photo to show.' : 'The numbers show the order. To choose another photo when all places are taken, remove one first.'}</p>
                  <div className="relative grid max-h-72 auto-rows-max grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-5 xl:grid-cols-4">
                    {studio.photos.map((photo, index) => {
                      const place = content.photos.indexOf(photo.id) + 1
                      const blocked = place === 0 && maxPhotos > 1 && content.photos.length >= maxPhotos
                      return (
                        <label key={photo.id} className={cn(
                          'relative aspect-square overflow-hidden rounded border has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
                          place ? 'border-primary ring-2 ring-primary' : 'border-border', blocked ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                        )}>
                          <input type="checkbox" checked={place > 0} disabled={blocked} onChange={() => togglePhoto(photo.id)} className="sr-only" />
                          <img src={photo.url} srcSet={photo.srcset ?? undefined} sizes="140px" alt={photo.alt || `Photo ${index + 1}`} loading="lazy" decoding="async" className="size-full object-cover" />
                          {place > 0 && <span className="absolute top-1 left-1 flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white"><span className="sr-only">, place </span>{place}</span>}
                        </label>
                      )
                    })}
                  </div>
                </>
              )}
            </fieldset>
          )}

          {(template.editable.mirrors || maxPhotos > 0) && (
            <fieldset className="min-w-0">
              <legend className="text-sm font-medium">Arrangement</legend>
              {template.editable.mirrors && <Switch label="Swap sides" on={content.mirrored} onChange={(on) => change({ mirrored: on })} hint="Moves what is on the left to the right." blocked={false} />}
              {maxPhotos > 0 && <Switch label="Black and white photos" on={content.mono} onChange={(on) => change({ mono: on })} blocked={false} />}
            </fieldset>
          )}

          {studio.palettes.length > 0 && (
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-medium">Color variation</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[{ key: null, name: 'Template colors', colors: [] }, ...studio.palettes].map((item) => (
                  <label key={item.name} className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-2 rounded border px-3 py-2 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
                    content.palette === item.key ? 'border-primary ring-2 ring-primary' : 'border-border',
                  )}>
                    <input type="radio" name={`${id}-palette`} checked={content.palette === item.key} onChange={() => change({ palette: item.key, accent: null })} className="sr-only" />
                    {item.colors.length > 0 && (
                      <span aria-hidden="true" className="flex shrink-0 overflow-hidden rounded-sm border border-border">
                        {item.colors.map((color) => <span key={color} className="h-5 w-3" style={{ backgroundColor: color }} />)}
                      </span>
                    )}
                    {item.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-medium">Accent color: {ACCENTS.find((item) => item.value === content.accent)?.name ?? content.accent}</legend>
            <div className="flex flex-wrap gap-2">
              {ACCENTS.map((item) => (
                <label key={item.name} title={item.name} style={{ backgroundColor: item.value ?? undefined }} className={cn(
                  'relative flex h-11 cursor-pointer items-center justify-center rounded-full border text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
                  item.value ? 'w-11 text-white' : 'gap-1.5 px-4', content.accent === item.value ? 'border-foreground ring-2 ring-foreground ring-offset-2' : 'border-border',
                )}>
                  <input type="radio" name={`${id}-accent`} checked={content.accent === item.value} onChange={() => change({ accent: item.value })} className="sr-only" />
                  {content.accent === item.value && <CheckIcon aria-hidden="true" className="size-4" />}
                  <span className={item.value ? 'sr-only' : undefined}>{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="min-w-0">
            <legend className="text-sm font-medium">From your profile</legend>
            <p className="mt-1 text-xs text-muted-foreground">Your business name, logo and contacts come from your profile. <Link href={`/supplier/${slug}`} className="text-brand-strong underline">Open your profile</Link></p>
            <Switch label="Show logo" on={content.show_logo} onChange={(on) => change({ show_logo: on })} blocked={!profile.has_logo && 'Your profile has no logo yet.'} />
            <Switch label="Show contact details" on={content.show_contact} onChange={(on) => change({ show_contact: on })} hint={profile.contacts.join(' · ')} blocked={profile.contacts.length === 0 && 'Your profile has no public phone, Facebook link or email yet.'} />
            <Switch label="Show QR code" on={content.show_qr} onChange={(on) => change({ show_qr: on })} hint="Opens your public profile." blocked={!profile.public && 'Your profile is not public yet.'} />
          </fieldset>

          <PromoCaption built={buildCaption({
            headline: can('headline') ? content.headline : null, subline: can('subline') ? content.subline : null, price: can('price') ? content.price : null,
            name: profile.name, category: studio.categories[0]?.name ?? null, town: profile.town, url: profile.public ? supplierShareUrl(slug) : null,
          })} />

          <div className="sticky bottom-(--tab-bar) z-10 -mx-1 grid gap-2 border-t border-border bg-background px-1 py-3">
            {error && <FormAlert error={error} />}
            <p role="status" className="text-sm empty:hidden">{busy === 'save' ? 'Saving…' : busy ? 'Preparing your picture…' : note || (tooLong ? 'Shorten the marked texts before you save.' : dirty ? 'You have unsaved changes.' : '')}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="lg" className="px-4 sm:px-6" disabled={!!busy || tooLong} onClick={() => void act('save', async () => { await savedId(); return 'Design saved.' })}>Save</Button>
              {template.formats.map((format) => (
                <Button key={format} type="button" size="lg" variant="outline" className="px-4" disabled={!!busy || tooLong} onClick={() => void download(format)}>
                  <DownloadIcon aria-hidden="true" className="hidden sm:block" /> <span className="sr-only sm:not-sr-only">Download</span> {format.toUpperCase()}
                </Button>
              ))}
              {canShareFiles() && (
                <Button type="button" size="lg" variant="outline" className="px-4" disabled={!!busy || tooLong} onClick={() => void share()}><ShareIcon aria-hidden="true" className="hidden sm:block" /> Share</Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Field({ id, label, length, max, children }: {
  id: string; label: string; length: number; max: number
  children: (field: { id: string; maxLength: number; 'aria-describedby'?: string; 'aria-invalid'?: true }) => ReactNode
}) {
  const over = length > max
  const near = length >= max * 0.8 // the count only matters close to the limit
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, maxLength: max, 'aria-describedby': near ? `${id}-count` : undefined, 'aria-invalid': over || undefined })}
      {near && <p id={`${id}-count`} className={cn('text-xs', over ? 'text-destructive' : 'text-muted-foreground')}>
        {over && `Keep this under ${max} characters. `}{length} of {max} characters
      </p>}
    </div>
  )
}

function Switch({ label, hint, on, blocked, onChange }: { label: string; hint?: string; on: boolean; /** Why it cannot be switched on. */ blocked: string | false; onChange: (on: boolean) => void }) {
  const id = useId()
  const text = blocked || hint
  return (
    <div className="mt-2">
      <label className={cn('flex min-h-11 items-center gap-3 text-sm font-medium', blocked ? 'cursor-not-allowed text-muted-foreground' : 'cursor-pointer')}>
        <input type="checkbox" role="switch" checked={on && !blocked} disabled={!!blocked} aria-describedby={text ? id : undefined} onChange={(event) => onChange(event.target.checked)} className="size-5 accent-primary" />
        {label}
      </label>
      {text && <p id={id} className="ml-8 text-xs break-words text-muted-foreground">{text}</p>}
    </div>
  )
}
