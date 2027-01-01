import { Optional } from '@/components/ui/label-text'
import { Link } from '@inertiajs/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDownIcon, EyeIcon } from 'dafyn'
import { useState, type FormEvent, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { PackageRow, type PublicPackage } from '@/components/public/package-row'
import { AlbumCreditsDialog, STATUS_CLASS, STATUS_LABEL } from '@/components/supplier/album-credits-dialog'
import { SpecFields } from '@/components/supplier/attributes-section'
import { fieldClass as inputClass } from '@/components/supplier/field-class'
import { fieldBox, formDialog, formFooter, PRICE_UNITS } from '@/components/supplier/form-layout'
import { LineList } from '@/components/supplier/line-list'
import { PackageTemplates } from '@/components/supplier/package-templates'
import { PriceRangeSlider } from '@/components/supplier/price-range-slider'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount, priceUnitLabel, savedAmount, upperPriceError, withCommas } from '@/lib/format/price'
import { createPackage, packagesKey, updatePackage, type Business, type PackageInput, type SupplierPackage, type SupplierService } from '@/lib/supplier/api'
import { specsFor } from '@/lib/supplier/attribute-fields'
import { attributesKey, getAttributes, type AttributeDefinition, type Specs } from '@/lib/supplier/attributes-api'
import { creditsKey, getCredits } from '@/lib/supplier/collaborators-api'
import { suggestionsFor, wholeEventSuggestions } from '@/lib/supplier/package-templates'
import { albumsKey, getAlbums, getPortfolio, isPublicPhoto, portfolioKey, type PortfolioAlbum } from '@/lib/supplier/portfolio-api'
import { listEventTypes, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { confirmDiscard } from '@/lib/unsaved'

const TEXT_DETAILS = ['extra_charges', 'duration', 'turnaround', 'areas', 'terms'] as const
type Draft = Record<(typeof TEXT_DETAILS)[number], string> & {
  category: string
  service: string
  whole: boolean
  full_event: string
  album: string
  name: string
  description: string
  price_type: PackageInput['price_type']
  price_from: string
  price_to: string
  /** A unit, 'custom' for the supplier's own words in `price_basis`, or '' for none. */
  price_unit: string
  price_basis: string
  min_guests: string
  max_guests: string
  inclusions: string[]
  exclusions: string[]
  specs: Specs
}

const draftOf = (item: SupplierPackage | null, category: string): Draft => ({
  category: item ? (item.category?.slug ?? '') : category,
  service: item?.service?.id ?? '',
  whole: !!item?.full_event,
  full_event: item?.full_event?.slug ?? '',
  album: item?.album?.id ?? '',
  name: item?.name ?? '',
  description: item?.description ?? '',
  price_type: item?.price_type ?? 'starting_at',
  price_from: savedAmount(item?.price_from),
  price_to: savedAmount(item?.price_to),
  price_unit: item?.price_unit ?? (item?.details.price_basis ? 'custom' : ''),
  price_basis: item?.details.price_basis ?? '',
  min_guests: item?.min_guests?.toString() ?? '',
  max_guests: item?.max_guests?.toString() ?? '',
  inclusions: item?.inclusions ?? [],
  exclusions: item?.details.exclusions ?? [],
  specs: item?.specs ?? {},
  extra_charges: item?.details.extra_charges ?? '',
  duration: item?.details.duration ?? '',
  turnaround: item?.details.turnaround ?? '',
  areas: item?.details.areas ?? '',
  terms: item?.details.terms ?? '',
})

/** Said under a field that was left empty. Its key is the draft key; the field's id is `package-` and that key. */
const MISSING: Partial<Record<keyof Draft, string>> = {
  category: 'Choose a category.', name: 'Give the package a name.', full_event: 'Choose the kind of event.', album: 'Choose an album.',
  price_from: 'Enter a price.', price_to: 'Enter the highest price.', price_basis: 'Say what the price is for.',
}
const GUESTS = 'Enter a whole number from 1 to 65,535.'
const fieldId = (key: string) => `package-${key.replaceAll('_', '-')}`

const lines = (value: string[]) => value.map((line) => line.trim()).filter(Boolean)

/** What is sent. A choice that is hidden (a whole event, a price) is not sent, but stays in the form in case they switch back. */
function inputOf(draft: Draft): Omit<PackageInput, 'specs'> {
  const priced = draft.price_type !== 'on_request'
  return {
    category: draft.category || null,
    service: draft.service || null,
    full_event: (draft.whole && draft.full_event) || null,
    album: (draft.whole && draft.full_event && draft.album) || null,
    name: draft.name.trim(),
    description: draft.description.trim() || null,
    price_type: draft.price_type,
    price_from: priced ? cleanAmount(draft.price_from) : null,
    price_to: draft.price_type === 'range' ? cleanAmount(draft.price_to) : null,
    price_unit: (priced && draft.price_unit !== 'custom' && draft.price_unit) || null,
    min_guests: draft.min_guests ? Number(draft.min_guests) : null,
    max_guests: draft.max_guests ? Number(draft.max_guests) : null,
    inclusions: lines(draft.inclusions),
    details: {
      price_basis: (priced && draft.price_unit === 'custom' && draft.price_basis.trim()) || null,
      exclusions: lines(draft.exclusions),
      extra_charges: draft.extra_charges.trim() || null,
      duration: draft.duration.trim() || null,
      turnaround: draft.turnaround.trim() || null,
      areas: draft.areas.trim() || null,
      terms: draft.terms.trim() || null,
    },
  }
}

/** Details as the API labels them for customers. */
const labeled = (definitions: AttributeDefinition[], specs: Specs): PublicPackage['specs'] => definitions.flatMap((field) => {
  const value = specs[field.key]
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return []
  const name = (key: string) => field.options.find((option) => option.key === key)?.label ?? key
  const shown = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : Array.isArray(value) ? value.map(name).join(', ') : field.value_type === 'single' ? name(String(value)) : String(value)
  return [{ label: field.label, value: shown, unit: field.unit }]
})

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-5 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div>
        <h3 id={id} className="text-base font-semibold">{title}</h3>
        {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

/** Categories whose packages are sized by guests even though their profile is a gallery. */
const GUEST_CATEGORIES = ['event-coordinators', 'event-styling-florists']
const selectClass = `h-11 ${inputClass}`

/** One form for every supplier category (WP-9.17). The category changes only what is suggested (lib/supplier/package-templates.ts). */
export function PackageForm({ business, services, item, copyOf, onSaved, onClose }: {
  business: Business
  services: SupplierService[]
  item: SupplierPackage | null
  /** A new package that starts from this one (WP-9.20). */
  copyOf?: SupplierPackage
  onSaved: (saved: SupplierPackage) => void
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const categories = business.categories.filter((category) => category.is_active)
  const [start] = useState(() => draftOf(item, categories[0]?.slug ?? ''))
  // Compared with an empty form, so closing an unsaved copy asks first.
  const [draft, setDraft] = useState(() => copyOf ? { ...draftOf(copyOf, ''), category: categories.some((one) => one.slug === copyOf.category?.slug) ? copyOf.category!.slug : '', name: `${copyOf.name} (copy)`.slice(0, 150) } : start)
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({})
  const set = (change: Partial<Draft>) => {
    setDraft((old) => ({ ...old, ...change }))
    // A changed field loses its message. The highest price is judged against the starting price, so it follows both.
    setErrors((old) => Object.fromEntries(Object.entries(old).filter(([key]) => !(key in change) && !(key === 'price_to' && 'price_from' in change))))
  }
  const [previewing, setPreviewing] = useState(false)
  const [managing, setManaging] = useState<PortfolioAlbum | null>(null)
  const [moreOpen, setMoreOpen] = useState(() => [...TEXT_DETAILS.map((key) => draft[key]), draft.service, ...draft.exclusions].some(Boolean) || Object.keys(draft.specs).length > 0)

  // Category details are sent only once their definitions load, so a failed load never clears them.
  const details = useQuery({ queryKey: attributesKey(business.id), queryFn: () => getAttributes(business.id) })
  const eventTypes = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const albums = useQuery({ queryKey: albumsKey(business.id), queryFn: () => getAlbums(business.id), enabled: draft.whole })
  const team = useQuery({ queryKey: creditsKey(business.id, draft.album), queryFn: () => getCredits(business.id, draft.album), enabled: draft.whole && draft.album !== '' })
  const photos = useQuery({ queryKey: portfolioKey(business.id), queryFn: () => getPortfolio(business.id), enabled: previewing && draft.whole && draft.album !== '' })
  const definitions = details.data?.find((one) => one.slug === draft.category)?.package_attributes ?? []

  const save = useMutation({
    mutationFn: () => {
      // A category an admin closed has no definitions here: leave its stored details out of the save instead of wiping them.
      const known = details.isSuccess && (!draft.category || details.data.some((one) => one.slug === draft.category))
      const input: PackageInput = { ...inputOf(draft), ...(known ? { specs: specsFor(definitions, draft.specs) } : {}) }
      return item ? updatePackage(business.id, item.id, input) : createPackage(business.id, input)
    },
    onSuccess: onSaved,
  })
  const dirty = JSON.stringify(draft) !== JSON.stringify(start)
  useLeaveWarning(dirty)
  // A save in progress keeps the form open: its answer closes it.
  const close = () => { if (!save.isPending && (!dirty || confirmDiscard())) onClose() }

  const category = categories.find((one) => one.slug === draft.category)
  const closed = item?.category && !categories.some((one) => one.slug === item.category!.slug) ? item.category : null
  const eventName = eventTypes.data?.find((one) => one.slug === draft.full_event)?.name ?? (item?.full_event?.slug === draft.full_event ? item.full_event.name : undefined)
  const suggestions = draft.whole ? wholeEventSuggestions(eventName) : suggestionsFor(draft.category)
  const ideas = [...new Set([...suggestions.templates.flatMap((template) => template.inclusions), ...(suggestions.inclusions ?? [])])]
  const menu = category?.presentation === 'menu' && !draft.whole
  const priced = draft.price_type !== 'on_request'
  const range = draft.price_type === 'range'
  const tooLow = range ? upperPriceError(draft) : ''
  // Guests: where packages are sized by them, and wherever a number is saved already, to edit or clear it.
  const showGuests = draft.whole || menu || category?.presentation === 'venue' || GUEST_CATEGORIES.includes(draft.category) || !!draft.min_guests || !!draft.max_guests
  const album = albums.data?.find((one) => one.id === draft.album)
  const waiting = team.data?.filter((credit) => credit.status === 'pending').length ?? 0

  const setCategory = (slug: string) => set({
    category: slug, specs: {},
    // A linked service of another category would be refused.
    service: services.find((one) => one.id === draft.service)?.category?.slug === slug ? draft.service : '',
  })
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const bad = [...event.currentTarget.elements].filter((one): one is HTMLInputElement => 'validity' in one && !(one as HTMLInputElement).validity.valid)
    const slots = [...Object.keys(MISSING), 'min_guests', 'max_guests'] as (keyof Draft)[]
    setErrors(Object.fromEntries(slots.flatMap((key) => {
      const field = bad.find((one) => one.id === fieldId(key))
      return field ? [[key, field.validity.valueMissing ? MISSING[key] : key.endsWith('guests') ? GUESTS : field.title || field.validationMessage]] : []
    })))
    if (!bad[0]) save.mutate()
    else if (slots.some((key) => bad[0].id === fieldId(key))) bad[0].focus()
    else {
      // A category detail: its message is the browser's own, and shows only in an open section.
      const section = bad[0].closest('details')
      if (section) section.open = true
      bad[0].reportValidity()
    }
  }
  const invalid = (key: keyof Draft) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `${fieldId(key)}-error` : undefined })
  const problem = (key: keyof Draft) => errors[key] && <p id={`${fieldId(key)}-error`} className="field-error">{errors[key]}</p>
  const templates = !item && suggestions.templates.length > 0 && <PackageTemplates templates={suggestions.templates} value={draft} onChange={set} />
  const detail = (key: (typeof TEXT_DETAILS)[number], label: string, placeholder: string, maxLength: number) => (
    <div className={fieldBox}>
      <Label htmlFor={`package-${key}`}>{label}</Label>
      {maxLength > 120
        ? <textarea id={`package-${key}`} rows={2} maxLength={maxLength} placeholder={placeholder} className={`field-sizing-content min-h-16 py-2 ${inputClass}`} value={draft[key]} onChange={(event) => set({ [key]: event.target.value })} />
        : <Input id={`package-${key}`} maxLength={maxLength} placeholder={placeholder} value={draft[key]} onChange={(event) => set({ [key]: event.target.value })} />}
    </div>
  )

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close() }}>
      <DialogContent className={formDialog}>
        <DialogHeader>
          <DialogTitle>{item ? 'Edit package' : 'Add package'}</DialogTitle>
          <DialogDescription>Pick your category, start from an example, then set your price.</DialogDescription>
        </DialogHeader>
        <form noValidate className="grid gap-6" onSubmit={submit}>
          <div className="grid gap-6">
            <Section id="package-basic" title="Basic information">
              <div className={fieldBox}>
                <Label htmlFor="package-category">Service category</Label>
                {/* An organizer's whole event, and a package saved before without one, may have no category. */}
                <select id="package-category" {...invalid('category')} required={!draft.whole && (!item || !!item.category)} className={selectClass} value={draft.category} onChange={(event) => setCategory(event.target.value)}>
                  <option value="">Choose a category</option>
                  {closed && <option value={closed.slug}>{closed.name} (closed)</option>}
                  {categories.map((one) => <option key={one.slug} value={one.slug}>{one.name}</option>)}
                </select>
                {problem('category')}
                {categories.length === 0 && <p className="text-sm">You have no category yet. <Link href={`/supplier/${business.slug}?edit=categories`} className="font-semibold text-brand-strong underline">Choose your categories first</Link>.</p>}
              </div>
              {!draft.whole && templates}
              <div className={fieldBox}>
                <Label htmlFor="package-name">Package name</Label>
                <Input id="package-name" {...invalid('name')} required minLength={2} maxLength={150} placeholder={`For example: ${suggestions.templates[0]?.name ?? 'Standard package'}`} value={draft.name} onChange={(event) => set({ name: event.target.value })} />
                {problem('name')}
              </div>
              <div className={fieldBox}>
                <Label htmlFor="package-description">Short description (optional)</Label>
                <textarea id="package-description" maxLength={5000} rows={3} placeholder="Say in one or two sentences what this package is for." className={`field-sizing-content min-h-20 py-2 ${inputClass}`} value={draft.description} onChange={(event) => set({ description: event.target.value })} />
                {!draft.description.trim() && (
                  <button type="button" className="min-h-11 rounded-lg bg-muted px-3 py-2 text-left text-sm hover:bg-muted/70" onClick={() => set({ description: suggestions.description })}>
                    <span className="font-semibold text-brand-strong">Use this text:</span> {suggestions.description}
                  </button>
                )}
              </div>
            </Section>

            <Section id="package-type" title="Package type">
              <div role="radiogroup" aria-labelledby="package-type" className="grid gap-3 sm:grid-cols-2">
                {([[false, 'Individual service', 'What your own business offers.'], [true, 'Whole-event package', 'You organize the event and bring other suppliers.']] as const).map(([whole, title, hint]) => (
                  <label key={title} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 has-checked:border-brand has-checked:bg-brand-subtle has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
                    <input type="radio" name="package-type" className="mt-0.5 size-5 shrink-0 accent-primary outline-none" checked={draft.whole === whole} onChange={() => set({ whole })} />
                    <span className="min-w-0"><span className="block text-sm font-semibold">{title}</span><span className="block text-sm text-muted-foreground">{hint}</span></span>
                  </label>
                ))}
              </div>
              {draft.whole && <>
                <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
                  <div className={fieldBox}>
                    <Label htmlFor="package-full-event">Kind of event</Label>
                    <select id="package-full-event" {...invalid('full_event')} required className={selectClass} value={draft.full_event} onChange={(event) => set({ full_event: event.target.value })}>
                      <option value="">Choose an event</option>
                      {item?.full_event && !eventTypes.data?.some((one) => one.slug === item.full_event!.slug) && <option value={item.full_event.slug}>{item.full_event.name}</option>}
                      {eventTypes.data?.map((one) => <option key={one.slug} value={one.slug}>{one.name}</option>)}
                    </select>
                    {problem('full_event')}
                  </div>
                  <div className={fieldBox}>
                    <Label htmlFor="package-album">Album of an event like this</Label>
                    <select id="package-album" {...invalid('album')} required className={selectClass} value={draft.album} onChange={(event) => set({ album: event.target.value })}>
                      <option value="">Choose an album</option>
                      {albums.data?.map((one) => <option key={one.id} value={one.id}>{one.title}{one.visibility === 'hidden' ? ' (hidden)' : ''}</option>)}
                    </select>
                    {problem('album')}
                  </div>
                </div>
                {albums.isError && <FormAlert error={toApiError(albums.error)} onRetry={() => void albums.refetch()} />}
                {albums.data?.length === 0 && <p className="text-sm">You have no albums yet. Make one under Manage photos first: customers see its photos, and its suppliers take part in this package.</p>}
                {!album && !!albums.data?.length && <p className="text-sm text-muted-foreground">Choose the album to add the other suppliers of this package.</p>}
                {album && (
                  <section aria-labelledby="package-team" className="grid gap-3 rounded-lg border border-border p-3">
                    <div>
                      <h4 id="package-team" className="text-sm font-semibold">Participating suppliers</h4>
                      <p className="mt-1 text-sm text-muted-foreground">You organize the event and set one price for all of it. Each supplier is asked first, and shows in the package only after they accept.</p>
                    </div>
                    {team.isError ? <FormAlert error={toApiError(team.error)} onRetry={() => void team.refetch()} />
                      : team.isPending ? <p className="text-sm text-muted-foreground">Loading suppliers…</p>
                        : team.data.length === 0 ? <p className="text-sm">No suppliers added yet.</p> : (
                          <ul className="divide-y divide-border">
                            {team.data.map((credit) => (
                              <li key={credit.id} className="flex items-center gap-3 py-2 text-sm">
                                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{credit.supplier.name}</span>{credit.role && <span className="block truncate text-muted-foreground">{credit.role}</span>}</span>
                                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_CLASS[credit.status]}`}>{STATUS_LABEL[credit.status]}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                    {waiting > 0 && <p role="status" className="text-sm text-warning">You can save now. Customers see the package after {waiting === 1 ? 'the pending supplier answers' : `all ${waiting} pending suppliers answer`}, or after you remove them.</p>}
                    <Button type="button" variant="outline" className="h-11 justify-self-start px-4" onClick={() => setManaging(album)}>Add or manage suppliers</Button>
                  </section>
                )}
                {templates}
              </>}
            </Section>

            <Section id="package-price" title="Pricing" hint="A guide for customers. You agree on the final price together.">
              <div className={fieldBox}>
                <Label htmlFor="package-price-type">Pricing type</Label>
                <select id="package-price-type" className={selectClass} value={draft.price_type} onChange={(event) => set({ price_type: event.target.value as PackageInput['price_type'] })}>
                  <option value="fixed">Fixed price</option>
                  <option value="range">Price range</option>
                  <option value="starting_at">Starting at</option>
                  <option value="on_request">Custom quotation</option>
                </select>
                {!priced && <p className="text-sm text-muted-foreground">No price needed. Customers see “Price on request” and ask you.</p>}
              </div>
              {priced && <>
                <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
                  <div className={fieldBox}>
                    <Label htmlFor="package-price-from">{range ? 'Starting price (₱)' : 'Price (₱)'}</Label>
                    <Input id="package-price-from" {...invalid('price_from')} required inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={draft.price_from} onChange={(event) => set({ price_from: event.target.value })} onBlur={() => set({ price_from: withCommas(draft.price_from) })} />
                    {problem('price_from')}
                  </div>
                  {range && (
                    <div className={fieldBox}>
                      <Label htmlFor="package-price-to">Highest price (₱)</Label>
                      <Input id="package-price-to" className="peer" ref={(input) => input?.setCustomValidity(tooLow)} aria-invalid={!!(errors.price_to || tooLow)} aria-describedby="package-price-to-error" required inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={draft.price_to} onChange={(event) => set({ price_to: event.target.value })} onBlur={() => set({ price_to: withCommas(draft.price_to) })} />
                      {problem('price_to') || <p id="package-price-to-error" className="field-error empty:hidden peer-focus:hidden">{tooLow}</p>}
                    </div>
                  )}
                  {range && <div className="sm:col-span-2"><PriceRangeSlider from={draft.price_from} to={draft.price_to} onChange={set} /></div>}
                  <div className={fieldBox}>
                    <Label htmlFor="package-price-unit">Price is for (optional)</Label>
                    <select id="package-price-unit" className={selectClass} value={draft.price_unit} onChange={(event) => set({ price_unit: event.target.value })}>
                      <option value="">Not specified</option>
                      {PRICE_UNITS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  {draft.price_unit === 'custom' && (
                    <div className={fieldBox}>
                      <Label htmlFor="package-price-basis">Your own words</Label>
                      <Input id="package-price-basis" {...invalid('price_basis')} required maxLength={60} placeholder="For example: for 3 hours" value={draft.price_basis} onChange={(event) => set({ price_basis: event.target.value })} />
                      {problem('price_basis')}
                    </div>
                  )}
                </div>
              </>}
            </Section>

            <Section id="package-included" title={menu ? 'Menu and inclusions' : "What's included"} hint="Customers compare packages by this list. Add numbers where you can, for example “2 photographers”.">
              <LineList id="package-inclusions" label={menu ? 'Dishes and services' : 'Included items'} itemLabel="Item" value={draft.inclusions} suggestions={ideas} onChange={(inclusions) => set({ inclusions })} />
              {showGuests && <div className="grid gap-5 sm:grid-cols-2 sm:gap-3">
                <div className={fieldBox}>
                  <Label htmlFor="package-min-guests">Minimum guests (optional)</Label>
                  <Input id="package-min-guests" {...invalid('min_guests')} type="number" min={1} max={65535} value={draft.min_guests} onChange={(event) => set({ min_guests: event.target.value })} />
                  {problem('min_guests')}
                </div>
                <div className={fieldBox}>
                  <Label htmlFor="package-max-guests">Maximum guests (optional)</Label>
                  <Input id="package-max-guests" {...invalid('max_guests')} type="number" min={1} max={65535} value={draft.max_guests} onChange={(event) => set({ max_guests: event.target.value })} />
                  {problem('max_guests')}
                </div>
                {(category?.presentation === 'venue' || menu) && (
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    Your largest maximum shows on your profile as “{menu ? 'Serves up to' : 'Up to'} … guests”, and customers can filter by it.
                  </p>
                )}
              </div>}
            </Section>

            <details className="group border-t border-border pt-2" open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                <span><span className="block text-base font-semibold">Additional details <Optional /></span><span className="block text-sm text-muted-foreground">What is not included, extra charges, duration, terms</span></span>
                <ChevronDownIcon aria-hidden="true" className="size-5 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="grid gap-5 pt-4">
                <LineList id="package-exclusions" label="Not included" itemLabel="Exclusion" value={draft.exclusions} suggestions={suggestions.exclusions.filter((one) => !draft.inclusions.includes(one))} onChange={(exclusions) => set({ exclusions })} />
                {detail('extra_charges', 'Additional charges', suggestions.examples.extraCharges, 500)}
                {detail('duration', 'Service duration', suggestions.examples.duration, 120)}
                {detail('turnaround', 'Delivery or completion', suggestions.examples.turnaround, 120)}
                {detail('areas', 'Service locations', 'For example: Kabankalan City and nearby towns', 300)}
                {detail('terms', 'Terms and conditions', suggestions.examples.terms, 2000)}
                <SpecFields idPrefix="package-spec" definitions={definitions} value={draft.specs} onChange={(specs) => set({ specs })} />
                {services.length > 0 && (
                  <div className={fieldBox}>
                    <Label htmlFor="package-service">Show under one of your services</Label>
                    <select id="package-service" className={selectClass} value={draft.service} onChange={(event) => {
                      const slug = services.find((one) => one.id === event.target.value)?.category?.slug ?? draft.category
                      set({ service: event.target.value, category: slug, ...(slug === draft.category ? {} : { specs: {} }) })
                    }}>
                      <option value="">None</option>
                      {/* A linked service that was deactivated later stays listed, so the form shows what it sends. */}
                      {services.filter((one) => one.is_active || one.id === draft.service).map((one) => <option key={one.id} value={one.id}>{one.name}{one.is_active ? '' : ' (hidden)'}</option>)}
                    </select>
                  </div>
                )}
              </div>
            </details>
          </div>

          <Button type="button" variant="outline" className="h-11 justify-self-start px-4" onClick={() => setPreviewing(true)}><EyeIcon aria-hidden="true" />Preview as a customer</Button>
          {save.isError && <FormAlert error={withFieldMessage(save.error)} />}
          <DialogFooter className={formFooter}>
            <Button type="button" variant="outline" size="lg" disabled={save.isPending} onClick={close}>Cancel</Button>
            <Button type="submit" size="lg" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save package'}</Button>
          </DialogFooter>
        </form>
        {managing && <AlbumCreditsDialog businessId={business.id} album={managing} publicItems={managing.items_count} onClose={() => { setManaging(null); void queryClient.invalidateQueries({ queryKey: packagesKey(business.id) }) }} />}
        {previewing && (
          <Dialog open onOpenChange={(open) => { if (!open) setPreviewing(false) }}>
            <DialogContent className="sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>Preview</DialogTitle>
                <DialogDescription>{business.name}{category && !draft.whole ? `, ${category.name}` : ''}. This is how customers see the package on your profile. {dirty ? 'Your changes are not saved yet.' : 'This is what is saved now.'}</DialogDescription>
              </DialogHeader>
              <ul className="border-y border-border">
                <PackageRow
                  pkg={previewOf(draft, eventName, labeled(definitions, draft.specs), services.find((one) => one.id === draft.service)?.price_unit ?? null)}
                  presentation={business.categories.find((one) => one.is_primary)?.presentation} organizer={business.name}
                  photos={(photos.data ?? []).filter((one) => one.album === draft.album && isPublicPhoto(one)).slice(0, 4).map((one) => ({ id: one.id, image_url: (one.image.card ?? one.image.thumb)?.url ?? null, alt_text: one.alt_text })).filter((one) => one.image_url)}
                  team={(team.data ?? []).filter((credit) => credit.status === 'accepted').map((credit) => ({ id: credit.id, name: credit.supplier.name, slug: credit.supplier.slug, role: credit.role }))}
                />
              </ul>
              {priced && !cleanAmount(draft.price_from) && <p className="text-sm text-warning">You have not set a price yet, so this shows “Price on request”.</p>}
              <p className="text-sm text-muted-foreground">The price is a guide. You and the customer agree on the final price.</p>
              <Button type="button" className="h-11 justify-self-end px-5" onClick={() => setPreviewing(false)}>Back to the form</Button>
            </DialogContent>
          </Dialog>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** The draft in the shape customers get it, made from exactly what would be sent. */
function previewOf(draft: Draft, event: string | undefined, specs: PublicPackage['specs'], serviceUnit: string | null): PublicPackage {
  const { details, price_unit, ...input } = inputOf(draft)
  return {
    ...input,
    name: input.name || 'Package name',
    full_event: input.full_event ? (event ?? null) : null,
    category: null, service: null, specs,
    price_unit: price_unit ?? serviceUnit,
    price_basis: price_unit ? priceUnitLabel(price_unit) : details.price_basis,
    details,
  }
}
