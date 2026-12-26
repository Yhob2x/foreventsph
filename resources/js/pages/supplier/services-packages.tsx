import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { InclusionSuggestions, PackageStarters } from '@/components/supplier/package-suggestions'
import { PriceRangeSlider } from '@/components/supplier/price-range-slider'
import { MakeQuotation } from '@/components/supplier/quotation-dialog'
import { QuotationList } from '@/components/supplier/quotation-list'
import { SpecFields } from '@/components/supplier/attributes-section'
import { fieldClass as inputClass } from '@/components/supplier/field-class'
import { SectionCard } from '@/components/supplier/section-card'
import { SkeletonService } from '@/components/skeletons'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useActiveBusiness } from '@/hooks/use-active-business'
import { useBusiness } from '@/hooks/use-business'
import { toApiError } from '@/lib/api'
import { toast } from '@/lib/toast'
import { withFieldMessage } from '@/lib/auth/form-errors'
import { specsFor } from '@/lib/supplier/attribute-fields'
import { attributesKey, getAttributes, type Specs } from '@/lib/supplier/attributes-api'
import { startersFor } from '@/lib/supplier/package-starters'
import { albumsKey, getAlbums } from '@/lib/supplier/portfolio-api'
import { listEventTypes, publicTaxonomyKeys } from '@/lib/taxonomy/public'
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount, packagePrice, servicePrice, withCommas } from '@/lib/format/price'
import {
  businessKey,
  createPackage,
  createService,
  deletePackage,
  deleteService,
  getPackages,
  getServices,
  packagesKey,
  servicesKey,
  updatePackage,
  updateService,
  type PackageInput,
  type ServiceInput,
  type SupplierPackage,
  type SupplierService,
} from '@/lib/supplier/api'
import { useLeaveWarning } from '@/hooks/use-leave-warning'
import { confirmDiscard } from '@/lib/unsaved'

type ServiceForm = {
  category: string
  name: string
  description: string
  price_from: string
  price_to: string
  price_unit: string
  specs: Specs
}
type PackageForm = {
  category: string
  service: string
  full_event: string
  album: string
  name: string
  description: string
  price_type: PackageInput['price_type']
  price_from: string
  price_to: string
  min_guests: string
  max_guests: string
  inclusions: string
  specs: Specs
}

const emptyService: ServiceForm = {
  category: '', name: '', description: '', price_from: '', price_to: '', price_unit: '', specs: {},
}
const emptyPackage: PackageForm = {
  category: '', service: '', full_event: '', album: '', name: '', description: '', price_type: 'starting_at',
  price_from: '', price_to: '', min_guests: '', max_guests: '', inclusions: '', specs: {},
}

/** A saved "25000.00" as the price box shows it: "25,000". */
const savedAmount = (value: string | null) => withCommas(value?.replace(/\.00$/, '') ?? '')

/** Shown under the upper price, and stops the save, when it is below the starting price. */
const upperPriceError = ({ price_from, price_to }: { price_from: string; price_to: string }) =>
  Number(cleanAmount(price_to) ?? NaN) < Number(cleanAmount(price_from) ?? NaN) ? 'The upper price must not be lower than the starting price.' : ''

// content-start: beside a taller field, the label stays at the top of its row.
const fieldClass = 'grid content-start gap-2'
const sectionClass = 'grid gap-5 border-t border-border pt-5'
const dialogClass = 'scroll-pb-24 sm:max-w-xl'
/** Cancel and Save stay in view while a long form scrolls. */
const footerClass = 'sticky -bottom-4 z-10 flex-row bg-popover *:h-11 *:flex-1 sm:*:flex-none'
const action = 'h-11 px-4'
/** Categories whose packages are sized by guests even though their profile is a gallery. */
const GUEST_CATEGORIES = ['event-coordinators', 'event-styling-florists']
const selectClass = `h-11 ${inputClass}`
/** Supplier-owned service catalogue and packages (M10). */
export function SupplierServicesPackagesPage() {
  const { active } = useActiveBusiness()
  const queryClient = useQueryClient()
  const business = useBusiness(active?.id)
  const services = useQuery({
    queryKey: servicesKey(active?.id ?? ''),
    queryFn: () => getServices(active!.id),
    enabled: !!active?.id,
  })
  const packages = useQuery({
    queryKey: packagesKey(active?.id ?? ''),
    queryFn: () => getPackages(active!.id),
    enabled: !!active?.id,
  })

  // Spec definitions per category (WP-2.13). Specs are sent only once these load, so a failed load never clears them.
  const details = useQuery({
    queryKey: attributesKey(active?.id ?? ''),
    queryFn: () => getAttributes(active!.id),
    enabled: !!active?.id,
  })
  // For a package that covers a whole event (WP-8.2).
  const eventTypes = useQuery({ queryKey: publicTaxonomyKeys.eventTypes, queryFn: listEventTypes })
  const albums = useQuery({ queryKey: albumsKey(active?.id ?? ''), queryFn: () => getAlbums(active!.id), enabled: !!active?.id })
  const definitionsFor = (scope: 'service_attributes' | 'package_attributes', category: string) =>
    details.data?.find((item) => item.slug === category)?.[scope] ?? []

  // A category an admin closed has no definitions here: leave its stored details out of the save instead of wiping them.
  const specsInput = (scope: 'service_attributes' | 'package_attributes', category: string, specs: Specs) =>
    details.isSuccess && (!category || details.data.some((item) => item.slug === category)) ? { specs: specsFor(definitionsFor(scope, category), specs) } : {}

  const [deleting, setDeleting] = useState<{ name: string; run: () => void } | null>(null)
  const [serviceOpen, setServiceOpen] = useState(false)
  const [packageOpen, setPackageOpen] = useState(false)
  const [editingService, setEditingService] = useState<SupplierService | null>(null)
  const [editingPackage, setEditingPackage] = useState<SupplierPackage | null>(null)
  const [serviceForm, setServiceForm] = useState<ServiceForm>(emptyService)
  const [packageForm, setPackageForm] = useState<PackageForm>(emptyPackage)
  const [serviceStart, setServiceStart] = useState<ServiceForm>(emptyService)
  const [packageStart, setPackageStart] = useState<PackageForm>(emptyPackage)

  const refresh = () => {
    if (!active?.id) return
    void queryClient.invalidateQueries({ queryKey: servicesKey(active.id) })
    void queryClient.invalidateQueries({ queryKey: packagesKey(active.id) })
    void queryClient.invalidateQueries({ queryKey: businessKey(active.id) })
  }

  // Opened again before the list reloads, an item must show what was just saved.
  const replaceSaved = <T extends { id: string }>(queryKey: readonly unknown[], saved: T) =>
    queryClient.setQueryData<T[]>(queryKey, (list) => list?.some((item) => item.id === saved.id) ? list.map((item) => (item.id === saved.id ? saved : item)) : list && [...list, saved])

  const serviceSave = useMutation({
    mutationFn: (input: ServiceInput) => editingService
      ? updateService(active!.id, editingService.id, input)
      : createService(active!.id, input),
    onSuccess: (saved) => { replaceSaved(servicesKey(active!.id), saved); setServiceOpen(false); setEditingService(null); setServiceForm(emptyService); toast('Service saved.'); refresh() },
  })
  const packageSave = useMutation({
    mutationFn: (input: PackageInput) => editingPackage
      ? updatePackage(active!.id, editingPackage.id, input)
      : createPackage(active!.id, input),
    onSuccess: (saved) => { replaceSaved(packagesKey(active!.id), saved); setPackageOpen(false); setEditingPackage(null); setPackageForm(emptyPackage); toast('Package saved.'); refresh() },
  })
  const serviceDelete = useMutation({
    mutationFn: (id: string) => deleteService(active!.id, id),
    onSuccess: () => { toast('Service deleted.'); refresh() },
  })
  const packageDelete = useMutation({
    mutationFn: (id: string) => deletePackage(active!.id, id),
    onSuccess: () => { toast('Package deleted.'); refresh() },
  })
  const serviceToggle = useMutation({
    mutationFn: ({ item, is_active }: { item: SupplierService; is_active: boolean }) =>
      updateService(active!.id, item.id, { is_active }),
    onSuccess: refresh,
  })
  const packageToggle = useMutation({
    mutationFn: ({ item, is_active }: { item: SupplierPackage; is_active: boolean }) =>
      updatePackage(active!.id, item.id, { is_active }),
    onSuccess: refresh,
  })

  const categories = business.data?.categories.filter((category) => category.is_active) ?? []
  const serviceItems = services.data ?? []
  const packageItems = packages.data ?? []
  const failed = [business, services, packages].find((query) => query.isError && !query.data)

  // An item in a category an admin closed keeps it, so its price can still be corrected.
  const closedCategory = (item: { category?: { slug: string; name: string } | null } | null) =>
    item?.category && !categories.some((category) => category.slug === item.category!.slug) ? <option value={item.category.slug}>{item.category.name} (closed)</option> : null
  const packagePresentation = categories.find((category) => category.slug === packageForm.category)?.presentation
  const starters = startersFor(packageForm.category, packageForm.full_event ? eventTypes.data?.find((item) => item.slug === packageForm.full_event)?.name ?? 'Other' : undefined)
  // Hidden guest fields still send their saved values; a package that already has them keeps them visible to edit or clear.
  const showGuests = packagePresentation === 'menu' || packagePresentation === 'venue' || GUEST_CATEGORIES.includes(packageForm.category) || !!packageForm.min_guests || !!packageForm.max_guests

  // The form as it was opened, to notice unsaved changes. An old error never returns in a new form.
  const startService = (item: SupplierService | null, form: ServiceForm) => {
    serviceSave.reset()
    setEditingService(item)
    setServiceForm(form)
    setServiceStart(form)
    setServiceOpen(true)
  }
  const serviceDirty = serviceOpen && JSON.stringify(serviceForm) !== JSON.stringify(serviceStart)
  const packageDirty = packageOpen && JSON.stringify(packageForm) !== JSON.stringify(packageStart)
  useLeaveWarning(serviceDirty || packageDirty)
  // A save in progress keeps its form open: closing it here would close the next form when the save ends.
  const closeService = () => {
    if (serviceSave.isPending) return
    if (!serviceDirty || confirmDiscard()) setServiceOpen(false)
  }
  const startPackage = (item: SupplierPackage | null, form: PackageForm) => {
    packageSave.reset()
    setEditingPackage(item)
    setPackageForm(form)
    setPackageStart(form)
    setPackageOpen(true)
  }
  const closePackage = () => {
    if (packageSave.isPending) return
    if (!packageDirty || confirmDiscard()) setPackageOpen(false)
  }

  const openNewService = () => startService(null, { ...emptyService, category: categories[0]?.slug ?? '' })
  const openEditService = (item: SupplierService) => {
    startService(item, {
      category: item.category?.slug ?? '',
      name: item.name,
      description: item.description ?? '',
      price_from: savedAmount(item.price_from),
      price_to: savedAmount(item.price_to),
      price_unit: item.price_unit ?? '',
      specs: item.specs ?? {},
    })
  }
  const openNewPackage = () => startPackage(null, { ...emptyPackage, category: categories[0]?.slug ?? '' })
  const openEditPackage = (item: SupplierPackage) => {
    startPackage(item, {
      category: item.category?.slug ?? '',
      service: item.service?.id ?? '',
      full_event: item.full_event?.slug ?? '',
      album: item.album?.id ?? '',
      name: item.name,
      description: item.description ?? '',
      price_type: item.price_type,
      price_from: savedAmount(item.price_from),
      price_to: savedAmount(item.price_to),
      min_guests: item.min_guests?.toString() ?? '',
      max_guests: item.max_guests?.toString() ?? '',
      inclusions: item.inclusions.join('\n'),
      specs: item.specs ?? {},
    })
  }

  const submitService = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    serviceSave.mutate({
      category: serviceForm.category,
      name: serviceForm.name.trim(),
      description: serviceForm.description.trim() || null,
      price_from: cleanAmount(serviceForm.price_from),
      price_to: cleanAmount(serviceForm.price_to),
      price_unit: serviceForm.price_unit || null,
      ...specsInput('service_attributes', serviceForm.category, serviceForm.specs),
    })
  }
  const submitPackage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    packageSave.mutate({
      category: packageForm.category || null,
      service: packageForm.service || null,
      full_event: packageForm.full_event || null,
      album: (packageForm.full_event && packageForm.album) || null,
      name: packageForm.name.trim(),
      description: packageForm.description.trim() || null,
      price_type: packageForm.price_type,
      price_from: cleanAmount(packageForm.price_from),
      price_to: cleanAmount(packageForm.price_to),
      min_guests: packageForm.min_guests ? Number(packageForm.min_guests) : null,
      max_guests: packageForm.max_guests ? Number(packageForm.max_guests) : null,
      inclusions: packageForm.inclusions.split('\n').map((line) => line.trim()).filter(Boolean),
      ...specsInput('package_attributes', packageForm.category, packageForm.specs),
    })
  }

  if (!active) return <AddBusiness />
  if (failed) return <div className="px-4 py-8 sm:px-6"><FormAlert error={toApiError(failed.error)} onRetry={() => void failed.refetch()} /></div>
  if (!business.data || !services.data || !packages.data) {
    return <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6"><SkeletonService label="Loading services and packages…" /></div>
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Services and packages</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Describe what your business offers and show indicative prices. Customers contact you directly; foreventsPh does not take payments.
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6">
        <SectionCard id="services" title="Services" description="Individual services your business provides. Each service belongs to one of your selected categories.">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{serviceItems.length} service{serviceItems.length === 1 ? '' : 's'}</p>
            <Button type="button" className="h-11" onClick={openNewService} disabled={categories.length === 0}>Add service</Button>
          </div>
          {categories.length === 0 && <p className="mb-3 text-sm">Each service needs a category. <Link href={`/supplier/${active.slug}?edit=categories`} className="font-semibold text-brand-strong underline">Choose your categories first</Link>.</p>}
          {serviceItems.length === 0 ? (
            <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">No services yet. Add the services customers can inquire about.</p>
          ) : (
            <ul className="divide-y divide-border">
              {serviceItems.map((item) => (
                <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{item.name}</h3>
                      <span className={item.is_active ? 'rounded-full bg-success/10 px-2 py-0.5 text-xs text-success' : 'rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground'}>
                        {item.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{item.category?.name ?? 'Category unavailable'} · {servicePrice(item)}</p>
                    {item.description && <p className="mt-2 whitespace-pre-wrap text-sm">{item.description}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1">
                    <Button type="button" variant="outline" className={action} aria-label={`Edit ${item.name}`} onClick={() => openEditService(item)}>Edit</Button>
                    <Button type="button" variant="ghost" className={action} aria-label={`${item.is_active ? 'Deactivate' : 'Activate'} ${item.name}`} disabled={serviceToggle.isPending} onClick={() => serviceToggle.mutate({ item, is_active: !item.is_active })}>{item.is_active ? 'Deactivate' : 'Activate'}</Button>
                    <Button type="button" variant="ghost" className={`${action} text-destructive hover:bg-destructive/10 hover:text-destructive`} aria-label={`Delete ${item.name}`} onClick={() => setDeleting({ name: item.name, run: () => serviceDelete.mutate(item.id) })}>Delete</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {serviceDelete.isError && <div className="mt-4"><FormAlert error={withFieldMessage(serviceDelete.error)} /></div>}
          {serviceToggle.isError && <div className="mt-4"><FormAlert error={withFieldMessage(serviceToggle.error)} /></div>}
        </SectionCard>

        <SectionCard id="packages" title="Packages" description="Bundle services into clearly described offers. Prices are indicative and do not represent a confirmed quote.">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{packageItems.length} package{packageItems.length === 1 ? '' : 's'}</p>
            <Button type="button" className="h-11" onClick={openNewPackage}>Add package</Button>
          </div>
          {packageItems.length === 0 ? (
            <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">No packages added yet. You can offer fixed, starting prices, price ranges, or price on request.</p>
          ) : (
            <ul className="divide-y divide-border">
              {packageItems.map((item) => (
                <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{item.name}</h3>
                      <span className={item.is_active ? 'rounded-full bg-success/10 px-2 py-0.5 text-xs text-success' : 'rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground'}>
                        {item.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{packagePrice(item)}{item.category ? ` · ${item.category.name}` : ''}{item.service ? ` · ${item.service.name}` : ''}</p>
                    {item.full_event && (
                      <p className="mt-1 text-sm">Covers a whole event: {item.full_event.name}. <span className="text-muted-foreground">{item.missing.length === 0 ? 'It shows in Full packages.' : `To show in Full packages it still needs ${new Intl.ListFormat('en', { type: 'conjunction' }).format(item.missing)}.`}</span></p>
                    )}
                    {item.min_guests || item.max_guests ? <p className="mt-1 text-xs text-muted-foreground">Guests: {item.min_guests ?? 'No minimum'}–{item.max_guests ?? 'No maximum'}</p> : null}
                    {item.description && <p className="mt-2 whitespace-pre-wrap text-sm">{item.description}</p>}
                    {item.inclusions.length > 0 ? <ul className="mt-2 list-inside list-disc text-sm text-muted-foreground">{item.inclusions.map((inclusion) => <li key={inclusion}>{inclusion}</li>)}</ul> : (
                      // Without inclusions a package reads like a plain service on the profile (owner 2026-12-24).
                      <p className="mt-2 text-sm text-muted-foreground">
                        No inclusions yet. Customers compare packages by what's included.{' '}
                        <button type="button" onClick={() => openEditPackage(item)} className="font-semibold text-brand-strong underline">Add what's included</button>
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1">
                    <Button type="button" variant="outline" className={action} aria-label={`Edit ${item.name}`} onClick={() => openEditPackage(item)}>Edit</Button>
                    {active.status !== 'suspended' && <MakeQuotation business={active} from={{ package: item.id }} about={item.name} />}
                    <Button type="button" variant="ghost" className={action} aria-label={`${item.is_active ? 'Deactivate' : 'Activate'} ${item.name}`} disabled={packageToggle.isPending} onClick={() => packageToggle.mutate({ item, is_active: !item.is_active })}>{item.is_active ? 'Deactivate' : 'Activate'}</Button>
                    <Button type="button" variant="ghost" className={`${action} text-destructive hover:bg-destructive/10 hover:text-destructive`} aria-label={`Delete ${item.name}`} onClick={() => setDeleting({ name: item.name, run: () => packageDelete.mutate(item.id) })}>Delete</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {packageDelete.isError && <div className="mt-4"><FormAlert error={withFieldMessage(packageDelete.error)} /></div>}
          {packageToggle.isError && <div className="mt-4"><FormAlert error={withFieldMessage(packageToggle.error)} /></div>}
        </SectionCard>

        <QuotationList business={active} />
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${deleting?.name ?? ''}”?`}
        description="Customers no longer see it. This cannot be undone. To hide it for a while, choose Deactivate instead."
        confirmLabel="Delete"
        onConfirm={() => { deleting?.run(); setDeleting(null) }}
        onClose={() => setDeleting(null)}
      />

      <Dialog open={serviceOpen} onOpenChange={(open) => { if (!open) closeService() }}>
        <DialogContent className={dialogClass}>
          <DialogHeader>
            <DialogTitle>{editingService ? 'Edit service' : 'Add service'}</DialogTitle>
            <DialogDescription>Keep the service name and price clear so customers know what to ask about.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-5" onSubmit={submitService}>
            <div className={fieldClass}>
              <Label htmlFor="service-name">Service name</Label>
              <Input id="service-name" required minLength={2} maxLength={150} value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} />
            </div>
            <div className={fieldClass}>
              <Label htmlFor="service-category">Category</Label>
              <select id="service-category" required className={selectClass} value={serviceForm.category} onChange={(event) => setServiceForm({ ...serviceForm, category: event.target.value, specs: {} })}>
                {closedCategory(editingService)}
                {categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
              </select>
            </div>
            <div className={fieldClass}>
              <Label htmlFor="service-description">Description (optional)</Label>
              <textarea id="service-description" maxLength={5000} rows={3} className={`py-2 ${inputClass}`} value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={fieldClass}>
                <Label htmlFor="service-price-from">Starting price (₱, optional)</Label>
                <Input id="service-price-from" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={serviceForm.price_from} onChange={(event) => setServiceForm({ ...serviceForm, price_from: event.target.value })} onBlur={() => setServiceForm({ ...serviceForm, price_from: withCommas(serviceForm.price_from) })} />
              </div>
              <div className={fieldClass}>
                <Label htmlFor="service-price-to">Upper price (₱, optional)</Label>
                <Input id="service-price-to" className="peer" ref={(input) => input?.setCustomValidity(upperPriceError(serviceForm))} aria-invalid={!!upperPriceError(serviceForm)} aria-describedby="service-price-to-error" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={serviceForm.price_to} onChange={(event) => setServiceForm({ ...serviceForm, price_to: event.target.value })} onBlur={() => setServiceForm({ ...serviceForm, price_to: withCommas(serviceForm.price_to) })} />
                <p id="service-price-to-error" className="text-sm text-destructive empty:hidden peer-focus:hidden">{upperPriceError(serviceForm)}</p>
              </div>
            </div>
            <div className={fieldClass}>
              <Label htmlFor="service-price-unit">Price unit (optional)</Label>
              <select id="service-price-unit" className={selectClass} value={serviceForm.price_unit} onChange={(event) => setServiceForm({ ...serviceForm, price_unit: event.target.value })}>
                <option value="">Not specified</option>
                <option value="per_event">Per event</option>
                <option value="per_hour">Per hour</option>
                <option value="per_day">Per day</option>
                <option value="per_head">Per head</option>
                <option value="per_item">Per item</option>
                <option value="per_set">Per set</option>
                <option value="per_trip">Per trip</option>
              </select>
            </div>
            <SpecFields idPrefix="service-spec" definitions={definitionsFor('service_attributes', serviceForm.category)} value={serviceForm.specs} onChange={(specs) => setServiceForm({ ...serviceForm, specs })} />
            {serviceSave.isError && <FormAlert error={withFieldMessage(serviceSave.error)} />}
            <DialogFooter className={footerClass}>
              <Button type="button" variant="outline" size="lg" disabled={serviceSave.isPending} onClick={closeService}>Cancel</Button>
              <Button type="submit" size="lg" disabled={serviceSave.isPending || (categories.length === 0 && !editingService)}>{serviceSave.isPending ? 'Saving…' : 'Save service'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={packageOpen} onOpenChange={(open) => { if (!open) closePackage() }}>
        <DialogContent className={dialogClass}>
          <DialogHeader>
            <DialogTitle>{editingPackage ? 'Edit package' : 'Add package'}</DialogTitle>
            <DialogDescription>Describe what is included. foreventsPh does not collect package payments or confirm bookings.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-5" onSubmit={submitPackage}>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={fieldClass}>
                <Label htmlFor="package-category">Category (optional)</Label>
                <select id="package-category" className={selectClass} value={packageForm.category} onChange={(event) => setPackageForm({ ...packageForm, category: event.target.value, specs: {} })}>
                  <option value="">Not specified</option>
                  {closedCategory(editingPackage)}
                  {categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
                </select>
              </div>
              <div className={fieldClass}>
                <Label htmlFor="package-full-event">Does it cover a whole event?</Label>
                <select id="package-full-event" className={selectClass} value={packageForm.full_event} onChange={(event) => setPackageForm({ ...packageForm, full_event: event.target.value })}>
                  <option value="">No, only a part of it</option>
                  {editingPackage?.full_event && !eventTypes.data?.some((item) => item.slug === editingPackage.full_event!.slug) && <option value={editingPackage.full_event.slug}>Yes, {editingPackage.full_event.name}</option>}
                  {eventTypes.data?.map((item) => <option key={item.slug} value={item.slug}>Yes, {item.name}</option>)}
                </select>
              </div>
              {packageForm.full_event && (
                <div className={fieldClass}>
                  <Label htmlFor="package-album">Album of an event like this</Label>
                  <select id="package-album" required className={selectClass} value={packageForm.album} onChange={(event) => setPackageForm({ ...packageForm, album: event.target.value })}>
                    <option value="">Choose an album</option>
                    {albums.data?.map((item) => <option key={item.id} value={item.id}>{item.title}{item.visibility === 'hidden' ? ' (hidden)' : ''}</option>)}
                  </select>
                </div>
              )}
              <p className="text-xs text-muted-foreground sm:col-span-2">{packageForm.full_event
                ? albums.data?.length === 0 ? 'You have no albums yet. Make one under Manage photos and credit the suppliers who worked with you.' : 'You are in charge of all suppliers, for your one price. Customers see the photos of this album and the suppliers it credits. We tell those suppliers.'
                : 'Choose Yes when you organize everything and bring the suppliers. Verified businesses then also show in Full packages.'}</p>
            </div>
            {!editingPackage && <PackageStarters starters={starters} value={packageForm} onChange={({ name, description, inclusions }) => setPackageForm({ ...packageForm, name, description, inclusions })} />}
            <section aria-labelledby="package-offer" className={sectionClass}>
              <h3 id="package-offer" className="text-base font-semibold">What customers get</h3>
              <div className={fieldClass}>
                <Label htmlFor="package-name">Package name</Label>
                <Input id="package-name" required minLength={2} maxLength={150} value={packageForm.name} onChange={(event) => setPackageForm({ ...packageForm, name: event.target.value })} />
              </div>
              <div className={fieldClass}>
                <Label htmlFor="package-description">Description (optional)</Label>
                <textarea id="package-description" maxLength={5000} rows={3} className={`py-2 ${inputClass}`} value={packageForm.description} onChange={(event) => setPackageForm({ ...packageForm, description: event.target.value })} />
              </div>
              <div className={fieldClass}>
                <Label htmlFor="package-inclusions">{packagePresentation === 'menu' ? 'Menu and inclusions (one item per line)' : "What's included (one item per line)"}</Label>
                <textarea id="package-inclusions" rows={4} maxLength={4000} className={`field-sizing-content min-h-26 py-2 ${inputClass}`} placeholder={packagePresentation === 'menu' ? 'Chicken inasal\nPancit\nWaiters and buffet setup' : 'Setup and cleanup\n8 hours of service\nFree delivery within the city'} value={packageForm.inclusions} onChange={(event) => setPackageForm({ ...packageForm, inclusions: event.target.value })} />
                <InclusionSuggestions starters={starters} value={packageForm.inclusions} onChange={(inclusions) => setPackageForm({ ...packageForm, inclusions })} />
              </div>
              {showGuests && <div className="grid gap-3 sm:grid-cols-2">
                <div className={fieldClass}>
                  <Label htmlFor="package-min-guests">Minimum guests (optional)</Label>
                  <Input id="package-min-guests" type="number" min={1} max={65535} value={packageForm.min_guests} onChange={(event) => setPackageForm({ ...packageForm, min_guests: event.target.value })} />
                </div>
                <div className={fieldClass}>
                  <Label htmlFor="package-max-guests">Maximum guests (optional)</Label>
                  <Input id="package-max-guests" type="number" min={1} max={65535} value={packageForm.max_guests} onChange={(event) => setPackageForm({ ...packageForm, max_guests: event.target.value })} />
                </div>
                {(packagePresentation === 'venue' || packagePresentation === 'menu') && (
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    Your largest maximum shows on your profile as “{packagePresentation === 'venue' ? 'Up to' : 'Serves up to'} … guests”, and customers can filter by it.
                  </p>
                )}
              </div>}
              <SpecFields idPrefix="package-spec" definitions={definitionsFor('package_attributes', packageForm.category)} value={packageForm.specs} onChange={(specs) => setPackageForm({ ...packageForm, specs })} />
            </section>
            <section aria-labelledby="package-price" className={sectionClass}>
              <h3 id="package-price" className="text-base font-semibold">Price</h3>
              <div className={fieldClass}>
                <Label htmlFor="package-price-type">Pricing method</Label>
                <select id="package-price-type" className={selectClass} value={packageForm.price_type} onChange={(event) => setPackageForm({ ...packageForm, price_type: event.target.value as PackageInput['price_type'], price_from: event.target.value === 'on_request' ? '' : packageForm.price_from, price_to: event.target.value === 'range' ? packageForm.price_to : '' })}>
                  <option value="fixed">Fixed price</option>
                  <option value="starting_at">Starting at</option>
                  <option value="range">Price range</option>
                  <option value="on_request">Price on request</option>
                </select>
              </div>
              {packageForm.price_type !== 'on_request' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className={fieldClass}>
                    <Label htmlFor="package-price-from">{packageForm.price_type === 'range' ? 'Starting price (₱)' : 'Price (₱)'}</Label>
                    <Input id="package-price-from" required inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={packageForm.price_from} onChange={(event) => setPackageForm({ ...packageForm, price_from: event.target.value })} onBlur={() => setPackageForm({ ...packageForm, price_from: withCommas(packageForm.price_from) })} />
                  </div>
                  {packageForm.price_type === 'range' && (
                    <div className={fieldClass}>
                      <Label htmlFor="package-price-to">Upper price (₱)</Label>
                      <Input id="package-price-to" className="peer" ref={(input) => input?.setCustomValidity(upperPriceError(packageForm))} aria-invalid={!!upperPriceError(packageForm)} aria-describedby="package-price-to-error" required inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={packageForm.price_to} onChange={(event) => setPackageForm({ ...packageForm, price_to: event.target.value })} onBlur={() => setPackageForm({ ...packageForm, price_to: withCommas(packageForm.price_to) })} />
                      <p id="package-price-to-error" className="text-sm text-destructive empty:hidden peer-focus:hidden">{upperPriceError(packageForm)}</p>
                    </div>
                  )}
                  {packageForm.price_type === 'range' && (
                    <div className="sm:col-span-2">
                      <PriceRangeSlider from={packageForm.price_from} to={packageForm.price_to} onChange={(change) => setPackageForm({ ...packageForm, ...change })} />
                    </div>
                  )}
                </div>
              )}
              <div className={fieldClass}>
                <Label htmlFor="package-service">Linked service (optional)</Label>
                <select id="package-service" className={selectClass} value={packageForm.service} onChange={(event) => {
                  const linkedService = serviceItems.find((item) => item.id === event.target.value)
                  setPackageForm({
                    ...packageForm,
                    service: event.target.value,
                    category: linkedService?.category?.slug ?? packageForm.category,
                    specs: (linkedService?.category?.slug ?? packageForm.category) === packageForm.category ? packageForm.specs : {},
                  })
                }}>
                  <option value="">None</option>
                  {/* A linked service that was deactivated later stays listed, so the form shows what it sends. */}
                  {serviceItems.filter((item) => item.is_active || item.id === packageForm.service).map((item) => <option key={item.id} value={item.id}>{item.name}{item.is_active ? '' : ' (inactive)'}</option>)}
                </select>
                <p className="text-xs text-muted-foreground">Priced per head? Link the per-head service, so customers see “per head”.</p>
              </div>
            </section>
            {packageSave.isError && <FormAlert error={withFieldMessage(packageSave.error)} />}
            <DialogFooter className={footerClass}>
              <Button type="button" variant="outline" size="lg" disabled={packageSave.isPending} onClick={closePackage}>Cancel</Button>
              <Button type="submit" size="lg" disabled={packageSave.isPending}>{packageSave.isPending ? 'Saving…' : 'Save package'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default SupplierServicesPackagesPage
