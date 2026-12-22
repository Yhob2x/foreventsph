import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { StatusBadge } from '@/components/admin/status-badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { withFieldMessage } from '@/lib/auth/form-errors'
import {
  adminAttributesKey,
  createAttribute,
  createOption,
  listAttributes,
  updateAttribute,
  updateOption,
  type AdminAttribute,
  type AttributeInput,
} from '@/lib/taxonomy/api'

const TYPES: [AdminAttribute['value_type'], string][] = [
  ['multi', 'Several choices'],
  ['single', 'One choice'],
  ['boolean', 'Yes / not stated'],
  ['integer', 'Number'],
  ['text', 'Short text'],
]
/** Where the detail is shown (WP-2.13). Album details are tags; service and package details are shown only, never filters. */
const SCOPES: [AdminAttribute['scope'], string][] = [
  ['supplier', 'Business profile'],
  ['album', 'Album tag'],
  ['service', 'Service spec'],
  ['package', 'Package spec'],
]
const canFilter = (attribute: Pick<AdminAttribute, 'scope' | 'value_type'>) =>
  (attribute.scope === 'supplier' || attribute.scope === 'album') && attribute.value_type !== 'integer' && attribute.value_type !== 'text'
const field = 'h-11 rounded-md border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

function AttributeRow({ category, attribute }: { category: string; attribute: AdminAttribute }) {
  const queryClient = useQueryClient()
  const refresh = () => void queryClient.invalidateQueries({ queryKey: adminAttributesKey(category) })
  const update = useMutation({ mutationFn: (input: AttributeInput) => updateAttribute(category, attribute.id, input), onSuccess: refresh })
  const option = useMutation({
    mutationFn: (input: { id?: number; label?: string; is_active?: boolean }) => input.id
      ? updateOption(category, attribute.id, input.id, { is_active: input.is_active })
      : createOption(category, attribute.id, { label: input.label }),
    onSuccess: refresh,
  })
  const [label, setLabel] = useState(attribute.label)
  const [newOption, setNewOption] = useState('')
  const hasOptions = attribute.value_type === 'single' || attribute.value_type === 'multi'
  const error = update.error ?? option.error

  return (
    <li className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">{attribute.label}</h3>
        <span className="text-sm text-muted-foreground">{attribute.key} · {SCOPES.find(([s]) => s === attribute.scope)?.[1]} · {TYPES.find(([t]) => t === attribute.value_type)?.[1]}{attribute.unit ? ` (${attribute.unit})` : ''}</span>
        <StatusBadge active={attribute.is_active} />
        {attribute.is_filterable && <span className="rounded-md border border-border px-2 py-0.5 text-xs font-semibold">Filter</span>}
        <span className="text-sm text-muted-foreground">Used {attribute.used_count}×</span>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">
          <span>Label</span>
          <input value={label} maxLength={100} onChange={(e) => setLabel(e.target.value)} className={field} />
        </label>
        <Button variant="outline" className="h-11" disabled={update.isPending || label.trim() === '' || label === attribute.label} onClick={() => update.mutate({ label })}>Save label</Button>
        {canFilter(attribute) && (
          <Button variant="outline" className="h-11" disabled={update.isPending} onClick={() => update.mutate({ is_filterable: !attribute.is_filterable })}>
            {attribute.is_filterable ? 'Stop using as filter' : 'Use as filter'}
          </Button>
        )}
        <Button variant="outline" className="h-11" disabled={update.isPending} aria-label={`${attribute.is_active ? 'Deactivate' : 'Activate'} ${attribute.label}`} onClick={() => update.mutate({ is_active: !attribute.is_active })}>
          {attribute.is_active ? 'Deactivate' : 'Activate'}
        </Button>
      </div>
      {hasOptions && (
        <div className="mt-4">
          <p className="text-sm font-medium">Choices</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {attribute.options.map((o) => (
              <li key={o.id} className="flex items-center gap-1 rounded-full border border-border py-1 pr-1 pl-3 text-sm">
                <span className={o.is_active ? '' : 'text-muted-foreground line-through'}>{o.label}</span>
                <button
                  type="button"
                  className="min-h-9 rounded-full px-2 text-xs font-semibold text-brand-strong hover:bg-muted"
                  aria-label={`${o.is_active ? 'Deactivate' : 'Activate'} ${o.label}`}
                  disabled={option.isPending}
                  onClick={() => option.mutate({ id: o.id, is_active: !o.is_active })}
                >
                  {o.is_active ? 'Deactivate' : 'Activate'}
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-2 flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (newOption.trim()) option.mutate({ label: newOption.trim() }, { onSuccess: () => setNewOption('') })
            }}
          >
            <label className="sr-only" htmlFor={`new-option-${attribute.id}`}>New choice for {attribute.label}</label>
            <input id={`new-option-${attribute.id}`} value={newOption} maxLength={100} placeholder="New choice" onChange={(e) => setNewOption(e.target.value)} className={field} />
            <Button type="submit" variant="outline" className="h-11" disabled={option.isPending || newOption.trim() === ''}>Add choice</Button>
          </form>
        </div>
      )}
      {error && <div className="mt-3"><FormAlert error={withFieldMessage(error)} /></div>}
    </li>
  )
}

/**
 * Category details for admins (WP-2.12, §5.1): what suppliers in this category can state, and which
 * of them are filters (up to 3). Nothing is deleted: deactivate a detail or a choice instead.
 */
export function CategoryAttributesDialog({ category, onClose }: { category: { slug: string; name: string }; onClose: () => void }) {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: adminAttributesKey(category.slug), queryFn: () => listAttributes(category.slug) })
  const create = useMutation({
    mutationFn: (input: AttributeInput) => createAttribute(category.slug, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: adminAttributesKey(category.slug) }),
  })
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const target = e.currentTarget
    create.mutate({
      label: String(form.get('label') ?? '').trim(),
      scope: form.get('scope') as AdminAttribute['scope'],
      value_type: form.get('value_type') as AdminAttribute['value_type'],
      unit: String(form.get('unit') ?? '').trim() || null,
      is_filterable: form.get('is_filterable') === 'on',
    }, { onSuccess: () => target.reset() })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{category.name} details</DialogTitle>
          <DialogDescription>
            What suppliers in this category can state on their profile, albums, services and packages. Up to 3 business or album details can be filters. Details are never deleted; deactivate them instead.
          </DialogDescription>
        </DialogHeader>
        {query.isPending && <p role="status" className="text-muted-foreground">Loading details…</p>}
        {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
        {query.isSuccess && (
          query.data.length === 0
            ? <p className="text-muted-foreground">No details yet. Add the first one.</p>
            : <ul className="grid gap-3">{query.data.map((a) => <AttributeRow key={a.id} category={category.slug} attribute={a} />)}</ul>
        )}
        <form onSubmit={add} className="mt-2 grid gap-3 rounded-lg bg-muted p-4">
          <h3 className="font-semibold">Add a detail</h3>
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm">
              <span>Label</span>
              <input name="label" required maxLength={100} className={`${field} bg-white`} />
            </label>
            <label className="grid gap-1 text-sm">
              <span>Shown on</span>
              <select name="scope" defaultValue="supplier" className={`${field} bg-white`}>
                {SCOPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span>Type</span>
              <select name="value_type" defaultValue="multi" className={`${field} bg-white`}>
                {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm">
              <span>Unit (numbers only)</span>
              <input name="unit" maxLength={16} placeholder="pax" className={`${field} w-28 bg-white`} />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="is_filterable" className="size-4 accent-primary" /> Use as filter
            </label>
            <Button type="submit" className="h-11" disabled={create.isPending}>{create.isPending ? 'Adding…' : 'Add detail'}</Button>
          </div>
          {create.isError && <FormAlert error={withFieldMessage(create.error)} />}
        </form>
      </DialogContent>
    </Dialog>
  )
}
