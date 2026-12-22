import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { StatusBadge } from '@/components/admin/status-badge'
import { TaxonomyFormDialog } from '@/components/admin/taxonomy-form-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { usePageTitle } from '@/hooks/use-page-title'
import { toApiError } from '@/lib/api'
import {
  adminTaxonomyKey,
  deleteTaxonomy,
  listTaxonomy,
  updateTaxonomy,
  type AdminCategory,
  type AdminEventType,
  type TaxonomyKind,
} from '@/lib/taxonomy/api'

type Item = AdminCategory | AdminEventType

/** `rowAction`: an extra button per row (categories: their details, WP-2.12). */
type Props = { kind: TaxonomyKind; title: string; noun: string; intro: string; rowAction?: (item: Item) => ReactNode }

/** Shared admin screen for categories and event types (M13). */
export function TaxonomyManager({ kind, title, noun, intro, rowAction }: Props) {
  usePageTitle(title)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Item | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Item | null>(null)

  const query = useQuery({
    queryKey: adminTaxonomyKey(kind),
    queryFn: (): Promise<Item[]> => (kind === 'categories' ? listTaxonomy('categories') : listTaxonomy('event-types')),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: adminTaxonomyKey(kind) })

  const toggle = useMutation({
    mutationFn: (item: Item) => updateTaxonomy(kind, item.slug, { is_active: !item.is_active }),
    onSuccess: () => void invalidate(),
  })

  const remove = useMutation({
    mutationFn: (item: Item) => deleteTaxonomy(kind, item.slug),
    onSuccess: () => {
      setDeleting(null)
      void invalidate()
    },
  })

  return (
    <div className="px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-muted-foreground">{intro}</p>
        </div>
        <Button
          size="lg"
          className="h-11"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          Add {noun}
        </Button>
      </div>

      {toggle.isError && (
        <div className="mt-6">
          <FormAlert error={toApiError(toggle.error)} />
        </div>
      )}

      {query.isPending && (
        <p role="status" aria-live="polite" className="mt-8 text-muted-foreground">
          Loading {title.toLowerCase()}…
        </p>
      )}
      {query.isError && (
        <div className="mt-8">
          <FormAlert error={toApiError(query.error)} />
        </div>
      )}
      {query.isSuccess && query.data.length === 0 && (
        <p className="mt-8 text-muted-foreground">No {title.toLowerCase()} yet. Add the first one.</p>
      )}

      {query.isSuccess && query.data.length > 0 && (
        <div className="mt-8 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="bg-muted text-left">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Name</th>
                <th scope="col" className="px-4 py-3 font-medium">URL name</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Suppliers</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Order</th>
                <th scope="col" className="px-4 py-3 font-medium">Status</th>
                <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((item) => (
                <tr key={item.slug} className="border-t border-border">
                  <th scope="row" className="px-4 py-3 text-left font-medium">{item.name}</th>
                  <td className="px-4 py-3 text-muted-foreground">{item.slug}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{item.supplier_count}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{item.sort_order}</td>
                  <td className="px-4 py-3"><StatusBadge active={item.is_active} /></td>
                  <td className="px-4 py-2">
                    <div className="flex justify-end gap-2">
                      {rowAction?.(item)}
                      <Button
                        variant="outline"
                        size="lg"
                        className="h-11"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => {
                          setEditing(item)
                          setFormOpen(true)
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="lg"
                        className="h-11"
                        aria-label={`${item.is_active ? 'Deactivate' : 'Activate'} ${item.name}`}
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(item)}
                      >
                        {item.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
                      {item.supplier_count === 0 && (
                        <Button
                          variant="destructive"
                          size="lg"
                          className="h-11"
                          aria-label={`Delete ${item.name}`}
                          onClick={() => {
                            remove.reset()
                            setDeleting(item)
                          }}
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <TaxonomyFormDialog kind={kind} noun={noun} item={editing} open={formOpen} onOpenChange={setFormOpen} />

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              No supplier uses this {noun}, so it can be deleted. This cannot be undone. To hide it but keep it, deactivate it
              instead.
            </DialogDescription>
          </DialogHeader>
          {remove.isError && <FormAlert error={toApiError(remove.error)} />}
          <DialogFooter>
            <Button variant="outline" size="lg" className="h-11" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="lg"
              className="h-11"
              disabled={remove.isPending}
              onClick={() => deleting && remove.mutate(deleting)}
            >
              {remove.isPending ? 'Deleting…' : `Delete ${noun}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
