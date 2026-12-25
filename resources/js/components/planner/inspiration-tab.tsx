import { Link } from '@inertiajs/react'
import { ImagesIcon, LightbulbIcon, PlusIcon } from 'dafyn'
import { useState } from 'react'
import { ItemDialog } from '@/components/planner/item-dialog'
import { Empty, TabHeader, type PlanTabProps } from '@/components/planner/tab-header'
import { useServiceOptions } from '@/components/planner/use-service-options'
import { FadeImage } from '@/components/public/fade-image'
import { Button } from '@/components/ui/button'
import { addPlanItem, removePlanItem, updatePlanItem, type PlanInspiration } from '@/lib/event-plans'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'

const NO_GROUP = 'Everything else'

export function InspirationTab({ plan, canEdit, change }: PlanTabProps) {
  const [open, setOpen] = useState<PlanInspiration | 'new' | null>(null)
  const item = open === 'new' ? null : open
  const services = useServiceOptions(item?.supplier_category)
  const names = [...new Set(plan.inspirations.map((entry) => entry.group).filter((name) => name !== null))]
  const groups = [...names, null].map((name) => ({ name: name ?? NO_GROUP, entries: plan.inspirations.filter((entry) => entry.group === name) })).filter((group) => group.entries.length > 0)

  return (
    <div>
      <TabHeader title="Inspiration" text="Photos from suppliers' portfolios and your own ideas. Photos stay the supplier's work and always link back to them.">
        {canEdit && <Button type="button" size="lg" onClick={() => setOpen('new')}><PlusIcon aria-hidden="true" /> Add an idea</Button>}
      </TabHeader>
      {groups.length === 0 ? (
        <Empty icon={ImagesIcon}>
          <p>Nothing here yet.</p>
          {canEdit && <><p className="mt-1 text-sm text-muted-foreground">Open any photo on foreventsPh and choose "Add to plan" to keep it here.</p><Button asChild className="mt-4 h-11 px-6"><Link href="/">Browse photos</Link></Button></>}
        </Empty>
      ) : (
        <div className="mt-6 grid gap-8">
          {groups.map((group) => (
            <section key={group.name} aria-label={group.name}>
              {names.length > 0 && <h3 className="mb-3 text-lg font-semibold break-words">{group.name}</h3>}
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
                {group.entries.map((entry) => (
                  <li key={entry.id} className="min-w-0">
                    {entry.photo ? (
                      <FadeImage src={entry.photo.url ?? undefined} srcSet={entry.photo.srcset ?? undefined} sizes={IMAGE_SIZES.grid} alt={entry.photo.alt_text || entry.photo.caption || `Work by ${entry.photo.supplier.name}`} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-lg object-cover" />
                    ) : entry.is_photo ? (
                      <p className="flex aspect-[4/3] items-center justify-center rounded-lg bg-muted p-3 text-center text-sm text-muted-foreground">This photo is no longer public</p>
                    ) : (
                      <p className="flex aspect-[4/3] flex-col items-center justify-center gap-2 overflow-hidden rounded-lg bg-brand-subtle p-4 text-center font-semibold break-words"><LightbulbIcon aria-hidden="true" className="size-7 shrink-0 text-brand-strong" /><span className="line-clamp-4 max-w-full">{entry.title}</span></p>
                    )}
                    {entry.photo && <Link href={`/suppliers/${entry.photo.supplier.slug}`} className="mt-1 flex min-h-11 w-fit items-center text-sm text-muted-foreground underline-offset-4 hover:underline"><span className="break-words">Photo by {entry.photo.supplier.name}</span></Link>}
                    {entry.is_photo && entry.title && <p className="text-sm font-medium break-words">{entry.title}</p>}
                    {entry.notes && <p className="mt-1 text-sm break-words whitespace-pre-line text-muted-foreground">{entry.notes}</p>}
                    {entry.link_url && <a href={entry.link_url} target="_blank" rel="noopener noreferrer nofollow" className="flex min-h-11 w-fit max-w-full items-center text-sm font-semibold underline"><span className="truncate">{new URL(entry.link_url).hostname}</span><span className="sr-only"> (opens in a new tab)</span></a>}
                    {entry.supplier_category && <p><Link href={`/categories/${entry.supplier_category.slug}`} className="inline-flex min-h-11 items-center text-sm text-brand-strong underline">Find {entry.supplier_category.name}</Link></p>}
                    {canEdit && <Button type="button" variant="ghost" className="-ml-3 h-11 px-3" aria-label={`Edit ${entry.title ?? (entry.photo ? `photo by ${entry.photo.supplier.name}` : 'photo')}`} onClick={() => setOpen(entry)}>Edit</Button>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {open && (
        <ItemDialog
          title={item ? (item.is_photo ? 'Edit photo' : 'Edit idea') : 'Add an idea'}
          isNew={!item}
          submitLabel={item ? 'Save' : 'Add idea'}
          fields={[
            { name: 'title', label: item?.is_photo ? 'Title (optional)' : 'Your idea', value: item?.title, required: !item?.is_photo, maxLength: 150 },
            { name: 'group', label: 'Group (optional)', value: item?.group, maxLength: 60, suggestions: [...new Set([...names, 'Colors', 'Flowers', 'Venue', 'Attire', 'Cake'])] },
            { name: 'link_url', label: 'Link (optional)', value: item?.link_url, maxLength: 500, hint: 'A page or photo you found elsewhere. Only people in this plan see it.' },
            { name: 'supplier_category', label: 'Service it is about', type: 'select', value: item?.supplier_category?.slug, options: services },
            { name: 'notes', label: 'Notes (optional)', type: 'textarea', value: item?.notes, maxLength: 2000 },
          ]}
          onSubmit={(values) => item
            ? change.save(() => updatePlanItem(plan.id, 'inspirations', item.id, values), 'Saved.')
            : change.save(() => addPlanItem(plan.id, 'inspirations', values), 'Idea added.')}
          onDelete={item ? () => change.save(() => removePlanItem(plan.id, 'inspirations', item.id), 'Removed from your plan.') : undefined}
          deleteLabel="Remove"
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
