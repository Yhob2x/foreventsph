import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { controlClass, textareaClass } from '@/components/admin/control-class'
import { PromoFiles } from '@/components/admin/promo-files'
import { PromoLivePreview } from '@/components/admin/promo-live-preview'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { toApiError } from '@/lib/api'
import { humanize } from '@/lib/admin/format'
import { fieldError, savePromoTemplate, type AdminPromoTemplate, type PromoOptions, type PromoSettings } from '@/lib/admin/promo-api'
import { confirmDiscard } from '@/lib/unsaved'

const COLOR_LABEL = { paper: 'Background', ink: 'Text', muted: 'Secondary text', accent: 'Highlight', soft: 'Second surface' } as const
const TEXT_LABEL = { headline: 'Headline', subline: 'Subline', body: 'Body text', price: 'Price', details: 'List, one item per line', cta: 'Call to action' } as const

const blank = (options: PromoOptions): PromoSettings => ({
  name: '', description: '', tier: 'free', purpose: options.purposes[0]?.key ?? '', composition: options.compositions[0]?.key ?? '', collection: null, categories: [],
  look: { paper: '#FFFFFF', ink: '#20231D', muted: '#5F6368', accent: '#0057FF', soft: '#EEF3FF', font: options.fonts[0]?.key ?? '' },
  copy: {}, ratios: options.ratios.map((ratio) => ratio.key), formats: [...options.formats],
  available_from: null, available_until: null, repeats_yearly: false, sort_order: 0,
})
const settingsOf = ({ name, description, tier, purpose, composition, collection, categories, look, copy, ratios, formats, available_from, available_until, repeats_yearly, sort_order }: AdminPromoTemplate): PromoSettings =>
  ({ name, description, tier, purpose, composition, collection, categories, look, copy, ratios, formats, available_from, available_until, repeats_yearly, sort_order })

function SelectField({ id, label, value, items, error, onChange }: { id: string; label: string; value: string; items: { key: string; label: string }[]; error?: string; onChange: (value: string) => void }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} className={controlClass}>
        {items.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
      </select>
      {error && <p id={`${id}-error`} className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** Checkboxes for a list value; the order of the options is kept. */
function CheckList<T extends string>({ legend, hint, items, value, error, onChange }: { legend: string; hint?: string; items: { key: T; label: string }[]; value: T[]; error?: string; onChange: (value: T[]) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="text-sm font-medium">{legend}</legend>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-1 flex flex-wrap gap-x-5">
        {items.map(({ key, label }) => (
          <label key={key} className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox" checked={value.includes(key)} aria-invalid={error ? true : undefined} className="size-4 accent-primary"
              onChange={(event) => onChange(items.map((item) => item.key).filter((item) => (item === key ? event.target.checked : value.includes(item))))}
            />
            {label}
          </label>
        ))}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </fieldset>
  )
}

type Props = { /** Null: a new template. */ template: AdminPromoTemplate | null; options: PromoOptions; onSaved: (template: AdminPromoTemplate) => void; onFilesChanged: (template: AdminPromoTemplate) => void; onClose: () => void }

/** Creates or edits a promo template next to a live preview. Mount it with the template's id as key. */
export function PromoTemplateDialog({ template, options, onSaved, onFilesChanged, onClose }: Props) {
  const [initial] = useState(() => (template ? settingsOf(template) : blank(options)))
  const [values, setValues] = useState(initial)
  const form = useRef<HTMLFormElement>(null)
  const set = (next: Partial<PromoSettings>) => setValues((current) => ({ ...current, ...next }))
  const layout = options.compositions.find((item) => item.key === values.composition)
  const fields = layout?.fields ?? []
  // Texts of another layout stay in the form while it is open, but only this layout's are sent.
  const texts: PromoSettings['copy'] = { ...values.copy, details: values.copy.details?.filter((line) => line.trim()) }
  const copy = Object.fromEntries(fields.filter((field) => texts[field]?.length).map((field) => [field, texts[field]])) as PromoSettings['copy']
  const save = useMutation({ mutationFn: () => savePromoTemplate(template?.id ?? null, { ...values, copy }), onSuccess: onSaved })
  const error = (field: string) => fieldError(save.error, field)
  useEffect(() => {
    if (save.isError) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [save.isError, save.error])
  const close = () => {
    if (save.isPending || (JSON.stringify(values) !== JSON.stringify(initial) && !confirmDiscard())) return
    onClose()
  }
  const affectsDesigns = !!template?.designs_count && (values.tier !== initial.tier || values.composition !== initial.composition)

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{template ? 'Edit template' : 'New template'}</DialogTitle>
          <DialogDescription>
            {template ? `${template.name} · ${humanize(template.status)}` : 'It is saved as a draft. Suppliers see it after you publish it.'}
          </DialogDescription>
        </DialogHeader>
        <form ref={form} noValidate className="grid gap-6" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="grid min-w-0 content-start gap-6">
              <FormAlert error={save.isError ? toApiError(save.error) : null} />
              <FormField id="promo-name" label="Name" maxLength={100} value={values.name} error={error('name')} onChange={(event) => set({ name: event.target.value })} />
              <FormField id="promo-description" label="Description" maxLength={255} hint="One line that tells suppliers when to use it." value={values.description} error={error('description')} onChange={(event) => set({ description: event.target.value })} />
              <div className="grid gap-5 sm:grid-cols-2">
                <SelectField id="promo-tier" label="Access" value={values.tier} error={error('tier')} items={[{ key: 'free', label: 'Free' }, { key: 'premium', label: 'Premium' }]} onChange={(tier) => set({ tier: tier as PromoSettings['tier'] })} />
                <SelectField id="promo-purpose" label="Purpose" value={values.purpose} error={error('purpose')} items={options.purposes} onChange={(purpose) => set({ purpose })} />
                <SelectField id="promo-composition" label="Layout" value={values.composition} error={error('composition')} items={options.compositions.map((item) => ({ key: item.key, label: `${item.label} (${item.photos} ${item.photos === 1 ? 'photo' : 'photos'})` }))} onChange={(composition) => set({ composition })} />
                <SelectField id="promo-collection" label="Collection" value={values.collection ?? ''} error={error('collection')} items={[{ key: '', label: 'No collection' }, ...options.collections.map((item) => ({ key: item.id, label: item.name }))]} onChange={(collection) => set({ collection: collection || null })} />
              </div>
              {affectsDesigns && (
                <p role="status" className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
                  Suppliers have {template.designs_count.toLocaleString('en-PH')} saved {template.designs_count === 1 ? 'design' : 'designs'} with this template. This change applies to them too.
                </p>
              )}
              <CheckList legend="Categories" hint="None checked: it suits every category." items={options.categories.map((item) => ({ key: item.slug, label: item.name }))} value={values.categories} error={error('categories')} onChange={(categories) => set({ categories })} />
              <div className="grid gap-5 sm:grid-cols-2">
                <CheckList legend="Shapes" items={options.ratios.map((item) => ({ key: item.key, label: humanize(item.key) }))} value={values.ratios} error={error('ratios')} onChange={(ratios) => set({ ratios })} />
                <CheckList legend="File types" items={options.formats.map((key) => ({ key, label: key.toUpperCase() }))} value={values.formats} error={error('formats')} onChange={(formats) => set({ formats })} />
              </div>

              <fieldset className="grid min-w-0 gap-4">
                <legend className="mb-2 font-semibold">Colors and font</legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  {options.colors.map((color) => (
                    <div key={color} className="flex items-start gap-2">
                      <input
                        type="color" aria-label={`${COLOR_LABEL[color]} color picker`} value={/^#[0-9a-f]{6}$/i.test(values.look[color]) ? values.look[color] : '#000000'}
                        onChange={(event) => set({ look: { ...values.look, [color]: event.target.value.toUpperCase() } })} className="mt-6 h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <FormField id={`promo-look-${color}`} label={COLOR_LABEL[color]} maxLength={7} spellCheck={false} value={values.look[color]} error={error(`look.${color}`)} onChange={(event) => set({ look: { ...values.look, [color]: event.target.value } })} />
                      </div>
                    </div>
                  ))}
                  <SelectField id="promo-font" label="Display font" value={values.look.font} error={error('look.font')} items={options.fonts} onChange={(font) => set({ look: { ...values.look, font } })} />
                </div>
              </fieldset>

              <fieldset className="grid min-w-0 gap-4">
                <legend className="mb-2 font-semibold">Starting text</legend>
                <p className="text-sm text-muted-foreground">Optional. Suppliers can change it. {'{name}'}, {'{category}'} and {'{location}'} become their own details.</p>
                {fields.map((field) => field === 'details' || field === 'body' ? (
                  <div key={field} className="grid gap-2">
                    <Label htmlFor={`promo-copy-${field}`}>{TEXT_LABEL[field]}</Label>
                    <textarea
                      id={`promo-copy-${field}`} rows={field === 'body' ? 3 : options.limits.details} className={textareaClass}
                      maxLength={field === 'body' ? options.limits.body : undefined}
                      aria-invalid={error(`copy.${field}`) ? true : undefined} aria-describedby={error(`copy.${field}`) ? `promo-copy-${field}-error` : undefined}
                      value={field === 'body' ? (values.copy.body ?? '') : (values.copy.details ?? []).join('\n')}
                      onChange={(event) => set({ copy: { ...values.copy, [field]: field === 'body' ? event.target.value : event.target.value === '' ? [] : event.target.value.split('\n') } })}
                    />
                    {field === 'details' && <p className="text-sm text-muted-foreground">Up to {options.limits.details} items of {options.limits.detail_length} characters.</p>}
                    {error(`copy.${field}`) && <p id={`promo-copy-${field}-error`} className="text-sm text-destructive">{error(`copy.${field}`)}</p>}
                  </div>
                ) : (
                  <FormField key={field} id={`promo-copy-${field}`} label={TEXT_LABEL[field]} maxLength={options.limits[field]} value={values.copy[field] ?? ''} error={error(`copy.${field}`)} onChange={(event) => set({ copy: { ...values.copy, [field]: event.target.value } })} />
                ))}
              </fieldset>

              <fieldset className="grid min-w-0 gap-4">
                <legend className="mb-2 font-semibold">Season</legend>
                <p className="text-sm text-muted-foreground">Leave empty to offer it all year.</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="promo-from" label="First day" type="date" value={values.available_from ?? ''} error={error('available_from')} onChange={(event) => set({ available_from: event.target.value || null })} />
                  <FormField id="promo-until" label="Last day" type="date" value={values.available_until ?? ''} error={error('available_until')} onChange={(event) => set({ available_until: event.target.value || null })} />
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={values.repeats_yearly} onChange={(event) => set({ repeats_yearly: event.target.checked })} className="size-4 accent-primary" />
                  Repeat every year on these days
                </label>
              </fieldset>
              <FormField id="promo-sort" label="Order" type="number" inputMode="numeric" min={0} hint="Lower numbers appear first." value={values.sort_order} error={error('sort_order')} onChange={(event) => set({ sort_order: Number(event.target.value) })} />
              {template ? <PromoFiles template={template} onChanged={onFilesChanged} /> : <p className="text-sm text-muted-foreground">After you create the draft, you can upload a library picture and artwork.</p>}
            </div>
            <div className="min-w-0 max-lg:order-first lg:sticky lg:top-0 lg:self-start">
              <PromoLivePreview settings={{ ...values, copy }} template={template} options={options} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="lg" onClick={close}>Close</Button>
            <Button type="submit" size="lg" disabled={save.isPending}>{save.isPending ? 'Saving…' : template ? 'Save changes' : 'Create draft'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
