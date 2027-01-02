import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@inertiajs/react'
import { ArrowDownIcon, ArrowUpIcon } from 'dafyn'
import { useState, type FormEvent } from 'react'
import { HelpLink } from '@/components/help/help-link'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { FormAlert } from '@/components/auth/form-alert'
import { AddBusiness } from '@/components/supplier/add-business'
import { fieldBox, formDialog, formFooter, PRICE_UNITS } from '@/components/supplier/form-layout'
import { PackageForm } from '@/components/supplier/package-form'
import { MakeQuotation } from '@/components/supplier/quotation-dialog'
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
  reorderOfferings,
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

/** Places a service or package one higher or lower; customers see the same order. */
function MoveButtons({ name, index, count, busy, onMove }: { name: string; index: number; count: number; busy: boolean; onMove: (step: -1 | 1) => void }) {
  if (count < 2) return null
  // aria-disabled, not disabled: that would drop the keyboard focus on every move.
  return ([['up', -1, index === 0, ArrowUpIcon], ['down', 1, index === count - 1, ArrowDownIcon]] as const).map(([way, step, atEnd, Icon]) => (
    <Button key={way} type="button" variant="ghost" className="size-11 px-0 aria-disabled:opacity-50" aria-disabled={atEnd || busy} aria-label={`Move ${name} ${way}`} onClick={() => { if (!atEnd && !busy) onMove(step) }}><Icon aria-hidden="true" /></Button>
  ))
}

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
  const [packageForm, setPackageForm] = useState<SupplierPackage | 'new' | { copyOf: SupplierPackage } | null>(null)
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

  const reorder = useMutation({
    mutationFn: ({ kind, next }: { kind: 'services' | 'packages'; next: { id: string }[]; note: string }) => reorderOfferings(active!.id, kind, next.map((item) => item.id)),
    onSuccess: (_, { kind, next, note }) => { queryClient.setQueryData((kind === 'services' ? servicesKey : packagesKey)(active!.id), next); toast(note) },
    onSettled: refresh,
  })
  const move = (kind: 'services' | 'packages', items: { id: string; name: string }[], index: number, step: -1 | 1) => {
    const next = [...items]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    reorder.mutate({ kind, next, note: `${items[index].name} moved to place ${index + step + 1} of ${items.length}.` })
  }

  const categories = business.data?.categories.filter((category) => category.is_active) ?? []
  const serviceItems = services.data ?? []
  const packageItems = packages.data ?? []
  const failed = [business, services, packages].find((query) => query.isError && !query.data)

  // An item in a category an admin closed keeps it, so its price can still be corrected.
  const closedCategory = (item: { category?: { slug: string; name: string } | null } | null) =>
    item?.category && !categories.some((category) => category.slug === item.category!.slug) ? <option value={item.category.slug}>{item.category.name} (closed)</option> : null
  // The form as it was opened, to notice unsaved changes. An old error never returns in a new form.
  const startService = (item: SupplierService | null, form: ServiceForm, start = form) => {
    serviceSave.reset()
    setEditingService(item)
    setServiceForm(form)
    setServiceStart(start)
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
  const formOf = (item: SupplierService): ServiceForm => ({
    category: item.category?.slug ?? '',
    name: item.name,
    description: item.description ?? '',
    price_from: savedAmount(item.price_from),
    price_to: savedAmount(item.price_to),
    price_unit: item.price_unit ?? '',
    specs: item.specs ?? {},
  })
  const openEditService = (item: SupplierService) => startService(item, formOf(item))
  /** A new service that starts from this one (WP-9.20). Compared with an empty form, so closing it unsaved asks first. */
  const openCopyService = (item: SupplierService) => {
    const category = categories.some((one) => one.slug === item.category?.slug) ? item.category!.slug : ''
    startService(null, { ...formOf(item), category, name: `${item.name} (copy)`.slice(0, 150) }, emptyService)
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
            What customers can ask you about, with your prices. They message you directly, and you agree on the final price together.
          </p>
          <HelpLink to="service-or-package">Should I add a service or a package?</HelpLink>
        </div>
      </div>

      <div className="mt-6 grid gap-6">
        <SectionCard id="services" title="Services" description="One thing you offer, for example “Photo coverage” or “Cake”, with a price if you like.">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{serviceItems.length} service{serviceItems.length === 1 ? '' : 's'}</p>
            <Button type="button" className="h-11" onClick={openNewService} disabled={categories.length === 0}>Add service</Button>
          </div>
          {categories.length === 0 && <p className="mb-3 text-sm">Each service needs a category. <Link href={`/supplier/${active.slug}?edit=categories`} className="font-semibold text-brand-strong underline">Choose your categories first</Link>.</p>}
          {serviceItems.length === 0 ? (
            <p className="rounded-lg bg-muted px-6 py-10 text-center text-sm text-muted-foreground">No services yet. Add what customers can ask you about.</p>
          ) : (
            <ul className="divide-y divide-border">
              {serviceItems.map((item, index) => (
                <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{item.name}</h3>
                      <span className={item.is_active ? 'rounded-full bg-success/10 px-2 py-0.5 text-xs text-success' : 'rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground'}>
                        {item.removed ? 'Taken offline by foreventsPh' : item.is_active ? 'Shown' : 'Hidden'}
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
                    <MoveButtons name={item.name} index={index} count={serviceItems.length} busy={reorder.isPending} onMove={(step) => move('services', serviceItems, index, step)} />
                    <Button type="button" variant="outline" className={action} aria-label={`Edit ${item.name}`} onClick={() => openEditService(item)}>Edit</Button>
                    <Button type="button" variant="ghost" className={action} aria-label={`Copy ${item.name}`} disabled={active.status === 'suspended'} onClick={() => openCopyService(item)}>Copy</Button>
                    {!item.removed && <Button type="button" variant="ghost" className={action} aria-label={`${item.is_active ? 'Hide' : 'Show'} ${item.name}`} disabled={serviceToggle.isPending} onClick={() => serviceToggle.mutate({ item, is_active: !item.is_active })}>{item.is_active ? 'Hide' : 'Show'}</Button>}
                    <Button type="button" variant="ghost" className={`${action} text-destructive hover:bg-destructive/10 hover:text-destructive`} aria-label={`Delete ${item.name}`} onClick={() => setDeleting({ name: item.name, run: () => serviceDelete.mutate(item.id) })}>Delete</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {reorder.isError && reorder.variables.kind === 'services' && <div className="mt-4"><FormAlert error={withFieldMessage(reorder.error)} /></div>}
          {serviceDelete.isError && <div className="mt-4"><FormAlert error={withFieldMessage(serviceDelete.error)} /></div>}
          {serviceToggle.isError && <div className="mt-4"><FormAlert error={withFieldMessage(serviceToggle.error)} /></div>}
        </SectionCard>

        <SectionCard id="packages" title="Packages" description="A ready-made offer: a name, a price and a list of what is included. Customers compare these first.">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{packageItems.length} package{packageItems.length === 1 ? '' : 's'}</p>
            <Button type="button" className="h-11" onClick={() => setPackageForm('new')}>Add package</Button>
          </div>
          {packageItems.length === 0 ? (
            <p className="rounded-lg bg-muted px-6 py-10 text-center text-sm text-muted-foreground">No packages added yet. Start from an example, then change it to fit your business.</p>
          ) : (
            <ul className="divide-y divide-border">
              {packageItems.map((item, index) => (
                <li key={item.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium">{item.name}</h3>
                      <span className={item.is_active ? 'rounded-full bg-success/10 px-2 py-0.5 text-xs text-success' : 'rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground'}>
                        {item.removed ? 'Taken offline by foreventsPh' : item.is_active ? 'Shown' : 'Hidden'}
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
                    <MoveButtons name={item.name} index={index} count={packageItems.length} busy={reorder.isPending} onMove={(step) => move('packages', packageItems, index, step)} />
                    <Button type="button" variant="outline" className={action} aria-label={`Edit ${item.name}`} onClick={() => setPackageForm(item)}>Edit</Button>
                    <Button type="button" variant="ghost" className={action} aria-label={`Copy ${item.name}`} disabled={active.status === 'suspended'} onClick={() => setPackageForm({ copyOf: item })}>Copy</Button>
                    {active.status !== 'suspended' && <MakeQuotation business={active} from={{ package: item.id }} about={item.name} />}
                    {!item.removed && <Button type="button" variant="ghost" className={action} aria-label={`${item.is_active ? 'Hide' : 'Show'} ${item.name}`} disabled={packageToggle.isPending} onClick={() => packageToggle.mutate({ item, is_active: !item.is_active })}>{item.is_active ? 'Hide' : 'Show'}</Button>}
                    <Button type="button" variant="ghost" className={`${action} text-destructive hover:bg-destructive/10 hover:text-destructive`} aria-label={`Delete ${item.name}`} onClick={() => setDeleting({ name: item.name, run: () => packageDelete.mutate(item.id) })}>Delete</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {reorder.isError && reorder.variables.kind === 'packages' && <div className="mt-4"><FormAlert error={withFieldMessage(reorder.error)} /></div>}
          {packageDelete.isError && <div className="mt-4"><FormAlert error={withFieldMessage(packageDelete.error)} /></div>}
          {packageToggle.isError && <div className="mt-4"><FormAlert error={withFieldMessage(packageToggle.error)} /></div>}
        </SectionCard>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete “${deleting?.name ?? ''}”?`}
        description="Customers no longer see it. This cannot be undone. To hide it for a while, choose Hide instead."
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
                <Label htmlFor="service-price-to">Highest price (₱, optional)</Label>
                <Input id="service-price-to" className="peer" ref={(input) => input?.setCustomValidity(upperPriceError(serviceForm))} aria-invalid={!!upperPriceError(serviceForm)} aria-describedby="service-price-to-error" inputMode="decimal" pattern={AMOUNT_PATTERN} title={AMOUNT_HINT} value={serviceForm.price_to} onChange={(event) => setServiceForm({ ...serviceForm, price_to: event.target.value })} onBlur={() => setServiceForm({ ...serviceForm, price_to: withCommas(serviceForm.price_to) })} />
                <p id="service-price-to-error" className="field-error empty:hidden peer-focus:hidden">{upperPriceError(serviceForm)}</p>
              </div>
            </div>
            <div className={fieldBox}>
              <Label htmlFor="service-price-unit">Price is for (optional)</Label>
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

      {packageForm && <PackageForm business={business.data} services={serviceItems} item={packageForm === 'new' || 'copyOf' in packageForm ? null : packageForm} copyOf={packageForm !== 'new' && 'copyOf' in packageForm ? packageForm.copyOf : undefined} onSaved={packageSaved} onClose={() => setPackageForm(null)} />}
    </div>
  )
}

export default SupplierServicesPackagesPage
