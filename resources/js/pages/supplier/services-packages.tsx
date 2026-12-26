import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { fieldBox, formDialog, formFooter, PRICE_UNITS } from '@/components/supplier/form-layout'
import { PackageForm } from '@/components/supplier/package-form'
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
import { AMOUNT_HINT, AMOUNT_PATTERN, cleanAmount, packagePrice, savedAmount, servicePrice, upperPriceError, withCommas } from '@/lib/format/price'
import {
  businessKey,
  createService,
  deletePackage,
  deleteService,
  getPackages,
  getServices,
  packagesKey,
  servicesKey,
  updatePackage,
  updateService,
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
const emptyService: ServiceForm = {
  category: '', name: '', description: '', price_from: '', price_to: '', price_unit: '', specs: {},
}
const action = 'h-11 px-4'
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
  const definitionsFor = (category: string) => details.data?.find((item) => item.slug === category)?.service_attributes ?? []

  // A category an admin closed has no definitions here: leave its stored details out of the save instead of wiping them.
  const specsInput = (category: string, specs: Specs) =>
    details.isSuccess && (!category || details.data.some((item) => item.slug === category)) ? { specs: specsFor(definitionsFor(category), specs) } : {}

  const [deleting, setDeleting] = useState<{ name: string; run: () => void } | null>(null)
  const [serviceOpen, setServiceOpen] = useState(false)
  const [editingService, setEditingService] = useState<SupplierService | null>(null)
  /** The package form: closed, for a new package, or for this one. */
  const [packageForm, setPackageForm] = useState<SupplierPackage | 'new' | null>(null)
  const [serviceForm, setServiceForm] = useState<ServiceForm>(emptyService)
  const [serviceStart, setServiceStart] = useState<ServiceForm>(emptyService)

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
  const packageSaved = (saved: SupplierPackage) => {
    replaceSaved(packagesKey(active!.id), saved)
    setPackageForm(null)
    toast('Package saved.')
    refresh()
  }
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
  // The form as it was opened, to notice unsaved changes. An old error never returns in a new form.
  const startService = (item: SupplierService | null, form: ServiceForm) => {
    serviceSave.reset()
    setEditingService(item)
    setServiceForm(form)
    setServiceStart(form)
    setServiceOpen(true)
  }
  const serviceDirty = serviceOpen && JSON.stringify(serviceForm) !== JSON.stringify(serviceStart)
  useLeaveWarning(serviceDirty)
  // A save in progress keeps its form open: closing it here would close the next form when the save ends.
  const closeService = () => {
    if (serviceSave.isPending) return
    if (!serviceDirty || confirmDiscard()) setServiceOpen(false)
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
  const submitService = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    serviceSave.mutate({
      category: serviceForm.category,
      name: serviceForm.name.trim(),
      description: serviceForm.description.trim() || null,
      price_from: cleanAmount(serviceForm.price_from),
      price_to: cleanAmount(serviceForm.price_to),
      price_unit: serviceForm.price_unit || null,
      ...specsInput(serviceForm.category, serviceForm.specs),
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
                    {item.description ? <p className="mt-2 whitespace-pre-wrap text-sm">{item.description}</p> : (
                      <p className="mt-2 text-sm text-muted-foreground">
                        No description yet. Customers see only the name and price.{' '}
                        <button type="button" aria-label={`Add a description to ${item.name}`} onClick={() => openEditService(item)} className="font-semibold text-brand-strong underline">Add a description</button>
                      </p>
                    )}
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
            <Button type="button" className="h-11" onClick={() => setPackageForm('new')}>Add package</Button>
          </div>
          {packageItems.length === 0 ? (
            <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">No packages added yet. You can offer fixed, starting prices, price ranges, or a custom quotation.</p>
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
                      <p className="mt-1 text-sm">Covers a whole event: {item.full_event.name}. {item.waiting_for > 0 && <span className="text-warning">Customers do not see it yet: {item.waiting_for === 1 ? '1 supplier has' : `${item.waiting_for} suppliers have`} not answered. </span>}<span className="text-muted-foreground">{item.missing.length === 0 ? 'It shows in Full packages.' : `To show in Full packages it still needs ${new Intl.ListFormat('en', { type: 'conjunction' }).format(item.missing)}.`}</span></p>
                    )}
                    {item.min_guests || item.max_guests ? <p className="mt-1 text-xs text-muted-foreground">Guests: {item.min_guests ?? 'No minimum'}–{item.max_guests ?? 'No maximum'}</p> : null}
                    {item.description && <p className="mt-2 whitespace-pre-wrap text-sm">{item.description}</p>}
                    {item.inclusions.length > 0 ? <ul className="mt-2 list-inside list-disc text-sm text-muted-foreground">{item.inclusions.map((inclusion) => <li key={inclusion}>{inclusion}</li>)}</ul> : (
                      // Without inclusions a package reads like a plain service on the profile (owner 2026-12-24).
                      <p className="mt-2 text-sm text-muted-foreground">
                        No inclusions yet. Customers compare packages by what's included.{' '}
                        <button type="button" onClick={() => setPackageForm(item)} className="font-semibold text-brand-strong underline">Add what's included</button>
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1">
                    <Button type="button" variant="outline" className={action} aria-label={`Edit ${item.name}`} onClick={() => setPackageForm(item)}>Edit</Button>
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
        <DialogContent className={formDialog}>
          <DialogHeader>
            <DialogTitle>{editingService ? 'Edit service' : 'Add service'}</DialogTitle>
            <DialogDescription>Keep the service name and price clear so customers know what to ask about.</DialogDescription>
          </DialogHeader>
          <form className="grid gap-5" onSubmit={submitService}>
            <div className={fieldBox}>
              <Label htmlFor="service-name">Service name</Label>
              <Input id="service-name" required minLength={2} maxLength={150} value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} />
            </div>
            <div className={fieldBox}>
              <Label htmlFor="service-category">Category</Label>
              <select id="service-category" required className={selectClass} value={serviceForm.category} onChange={(event) => setServiceForm({ ...serviceForm, category: event.target.value, specs: {} })}>
                {closedCategory(editingService)}
                {categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
              </select>
            </div>
            <div className={fieldBox}>
              <Label htmlFor="service-description">Description (optional)</Label>
              <textarea id="service-description" maxLength={5000} rows={3} className={`py-2 ${inputClass}`} value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className={fieldBox}>
                <Label htmlFor="service-price-from">Starting price (₱, optional)</Label>
                <Input id="service-price-from" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={serviceForm.price_from} onChange={(event) => setServiceForm({ ...serviceForm, price_from: event.target.value })} onBlur={() => setServiceForm({ ...serviceForm, price_from: withCommas(serviceForm.price_from) })} />
              </div>
              <div className={fieldBox}>
                <Label htmlFor="service-price-to">Upper price (₱, optional)</Label>
                <Input id="service-price-to" className="peer" ref={(input) => input?.setCustomValidity(upperPriceError(serviceForm))} aria-invalid={!!upperPriceError(serviceForm)} aria-describedby="service-price-to-error" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={serviceForm.price_to} onChange={(event) => setServiceForm({ ...serviceForm, price_to: event.target.value })} onBlur={() => setServiceForm({ ...serviceForm, price_to: withCommas(serviceForm.price_to) })} />
                <p id="service-price-to-error" className="text-sm text-destructive empty:hidden peer-focus:hidden">{upperPriceError(serviceForm)}</p>
              </div>
            </div>
            <div className={fieldBox}>
              <Label htmlFor="service-price-unit">Price unit (optional)</Label>
              <select id="service-price-unit" className={selectClass} value={serviceForm.price_unit} onChange={(event) => setServiceForm({ ...serviceForm, price_unit: event.target.value })}>
                <option value="">Not specified</option>
                {PRICE_UNITS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <SpecFields idPrefix="service-spec" definitions={definitionsFor(serviceForm.category)} value={serviceForm.specs} onChange={(specs) => setServiceForm({ ...serviceForm, specs })} />
            {serviceSave.isError && <FormAlert error={withFieldMessage(serviceSave.error)} />}
            <DialogFooter className={formFooter}>
              <Button type="button" variant="outline" size="lg" disabled={serviceSave.isPending} onClick={closeService}>Cancel</Button>
              <Button type="submit" size="lg" disabled={serviceSave.isPending || (categories.length === 0 && !editingService)}>{serviceSave.isPending ? 'Saving…' : 'Save service'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {packageForm && <PackageForm business={business.data} services={serviceItems} item={packageForm === 'new' ? null : packageForm} onSaved={packageSaved} onClose={() => setPackageForm(null)} />}
    </div>
  )
}

export default SupplierServicesPackagesPage
