import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { AdminPage } from '@/components/admin/admin-page'
import { rowButtonClass } from '@/components/admin/control-class'
import { ActionsCell, Cell, DataTable, Row, RowHeader, type Column } from '@/components/admin/data-table'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { EmptyState, Notice } from '@/components/admin/list-states'
import { FormAlert } from '@/components/auth/form-alert'
import { StatusBadge } from '@/components/admin/status-badge'
import { TaxonomyFormDialog } from '@/components/admin/taxonomy-form-dialog'
import { SkeletonTable } from '@/components/skeletons'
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

const COLUMNS: Column[] = [
  { label: 'Name' }, { label: 'URL name' }, { label: 'Suppliers', align: 'right' }, { label: 'Order', align: 'right' },
  { label: 'Status' }, { label: 'Actions', srOnly: true },
]

/** `rowAction`: an extra button per row (categories: their details, WP-2.12). */
type Props = { kind: TaxonomyKind; title: string; noun: string; intro: string; rowAction?: (item: Item) => ReactNode }

/** Shared admin screen for categories and event types (M13). */
export function TaxonomyManager({ kind, title, noun, intro, rowAction }: Props) {
  usePageTitle(title)
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<Item | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Item | null>(null)
  const [hiding, setHiding] = useState<Item | null>(null)
  const [done, setDone] = useState('')

  const query = useQuery({
    queryKey: adminTaxonomyKey(kind),
    queryFn: (): Promise<Item[]> => (kind === 'categories' ? listTaxonomy('categories') : listTaxonomy('event-types')),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: adminTaxonomyKey(kind) })

  const toggle = useMutation({
    mutationFn: (item: Item) => updateTaxonomy(kind, item.slug, { is_active: !item.is_active }),
    onSuccess: (_, item) => {
      setDone(`${item.name} ${item.is_active ? 'deactivated' : 'activated'}.`)
    },
    // Also after a refusal: another admin may have changed it already.
    onSettled: () => void invalidate(),
  })
  const offline = hiding && 'offline_if_hidden_count' in hiding ? hiding.offline_if_hidden_count : 0
  const saving = (item: Item) => toggle.isPending && toggle.variables?.slug === item.slug
  // Hiding an item suppliers use takes it out of their search results, so ask first.
  const onToggle = (item: Item) => {
    setDone('')
    if (item.is_active && item.supplier_count > 0) setHiding(item)
    else toggle.mutate(item)
  }

  const remove = useMutation({
    mutationFn: (item: Item) => deleteTaxonomy(kind, item.slug),
    onSuccess: () => setDeleting(null),
    onSettled: () => void invalidate(),
  })

  return (
    <AdminPage
      title={title}
      intro={intro}
      actions={
        <Button
          size="lg"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          Add {noun}
        </Button>
      }
    >
      <Notice>{done}</Notice>
      {toggle.isError && <FormAlert error={toApiError(toggle.error)} />}
      {query.isPending && <SkeletonTable label={`Loading ${title.toLowerCase()}…`} columns={COLUMNS} rows={6} />}
      {query.isError && <FormAlert error={toApiError(query.error)} onRetry={() => void query.refetch()} />}
      {query.isSuccess && query.data.length === 0 && <EmptyState>No {title.toLowerCase()} yet. Add the first one.</EmptyState>}

      {query.isSuccess && query.data.length > 0 && (
        <DataTable caption={title} columns={COLUMNS}>
          {query.data.map((item) => (
            <Row key={item.slug}>
              <RowHeader>{item.name}</RowHeader>
              <Cell label="URL name" className="text-muted-foreground">{item.slug}</Cell>
              <Cell label="Suppliers" align="right">{item.supplier_count}</Cell>
              <Cell label="Order" align="right">{item.sort_order}</Cell>
              <Cell label="Status"><StatusBadge active={item.is_active} /></Cell>
              <ActionsCell>
                {rowAction?.(item)}
                <Button
                  variant="outline"
                  size="sm"
                  className={rowButtonClass}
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
                  size="sm"
                  className={`${rowButtonClass} md:w-24`}
                  aria-label={`${item.is_active ? 'Deactivate' : 'Activate'} ${item.name}`}
                  disabled={saving(item)}
                  onClick={() => onToggle(item)}
                >
                  {saving(item) ? 'Saving…' : item.is_active ? 'Deactivate' : 'Activate'}
                </Button>
                {/* Same-width slot when there is no Delete, so the other buttons line up across rows. */}
                {item.supplier_count > 0 && <span aria-hidden="true" className="hidden md:block md:w-20" />}
                {item.supplier_count === 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className={`${rowButtonClass} text-destructive hover:text-destructive md:w-20`}
                    aria-label={`Delete ${item.name}`}
                    onClick={() => {
                      remove.reset()
                      setDeleting(item)
                    }}
                  >
                    Delete
                  </Button>
                )}
              </ActionsCell>
            </Row>
          ))}
        </DataTable>
      )}

      {/* Mounted per opening, so a cancelled edit never comes back. */}
      {formOpen && <TaxonomyFormDialog kind={kind} noun={noun} item={editing} open onOpenChange={setFormOpen} />}

      <ConfirmDialog
        open={hiding !== null}
        title={`Hide ${hiding?.name}?`}
        description={`${hiding?.supplier_count} ${hiding?.supplier_count === 1 ? 'supplier loses' : 'suppliers lose'} this ${noun} in search.${offline > 0 ? ` ${offline} ${offline === 1 ? 'goes' : 'go'} offline completely until they choose another.` : ''} You can activate it again later.`}
        confirmLabel={`Deactivate ${noun}`}
        onConfirm={() => {
          if (hiding) toggle.mutate(hiding)
          setHiding(null)
        }}
        onClose={() => setHiding(null)}
      />

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              No supplier uses this {noun}. It can be deleted unless a customer request still needs it. This cannot be undone. To hide it but keep it, deactivate it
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
    </AdminPage>
  )
}
