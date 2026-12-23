import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toApiError } from '@/lib/api'
import { deleteCollection, fieldError, saveCollection, type AdminPromoCollection, type CollectionInput } from '@/lib/admin/promo-api'

function CollectionForm({ collection, onChanged }: { collection: AdminPromoCollection | null; onChanged: () => void }) {
  const [values, setValues] = useState<CollectionInput>({
    name: collection?.name ?? '', description: collection?.description ?? null, is_active: collection?.is_active ?? true, sort_order: collection?.sort_order ?? 0,
  })
  const set = (next: Partial<CollectionInput>) => setValues((current) => ({ ...current, ...next }))
  const save = useMutation({
    mutationFn: () => saveCollection(collection?.id ?? null, values),
    onSuccess: () => { if (!collection) set({ name: '', description: null }); onChanged() },
  })
  const remove = useMutation({ mutationFn: () => deleteCollection(collection!.id), onSuccess: onChanged })
  const id = `collection-${collection?.id ?? 'new'}`
  const busy = save.isPending || remove.isPending
  const failed = save.error ?? remove.error

  return (
    <form
      noValidate aria-label={collection?.name ?? 'New collection'} className="grid gap-4 rounded-lg border border-border p-4"
      onSubmit={(event) => { event.preventDefault(); remove.reset(); save.mutate() }}
    >
      {failed && <FormAlert error={toApiError(failed)} />}
      <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
        <FormField id={`${id}-name`} label="Name" maxLength={100} value={values.name} error={fieldError(save.error, 'name')} onChange={(event) => set({ name: event.target.value })} />
        <FormField id={`${id}-sort`} label="Order" type="number" inputMode="numeric" min={0} value={values.sort_order} error={fieldError(save.error, 'sort_order')} onChange={(event) => set({ sort_order: Number(event.target.value) })} />
      </div>
      <FormField id={`${id}-description`} label="Description (optional)" maxLength={255} value={values.description ?? ''} error={fieldError(save.error, 'description')} onChange={(event) => set({ description: event.target.value || null })} />
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={values.is_active} onChange={(event) => set({ is_active: event.target.checked })} className="size-4 accent-primary" />
        Show this collection to suppliers
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11" variant={collection ? 'outline' : 'default'} disabled={busy}>{save.isPending ? 'Saving…' : collection ? 'Save' : 'Add collection'}</Button>
        {collection && (collection.templates_count === 0
          ? <Button type="button" variant="destructive" className="h-11" disabled={busy} onClick={() => { save.reset(); remove.mutate() }}>Delete</Button>
          : <span className="text-sm text-muted-foreground">{collection.templates_count} {collection.templates_count === 1 ? 'template' : 'templates'}. Only an empty collection can be deleted.</span>)}
        <span role="status" className="text-sm text-success">{save.isSuccess && !busy ? 'Saved.' : ''}</span>
      </div>
    </form>
  )
}

/** Collections group templates in the supplier's library. */
export function PromoCollectionsDialog({ collections, onChanged, onClose }: { collections: AdminPromoCollection[]; onChanged: () => void; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Collections</DialogTitle>
          <DialogDescription>Groups in the template library. Hiding a collection does not hide its templates.</DialogDescription>
        </DialogHeader>
        {collections.map((collection) => <CollectionForm key={collection.id} collection={collection} onChanged={onChanged} />)}
        <h3 className="font-semibold">Add a collection</h3>
        <CollectionForm collection={null} onChanged={onChanged} />
      </DialogContent>
    </Dialog>
  )
}
