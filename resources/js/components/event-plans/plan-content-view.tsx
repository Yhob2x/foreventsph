import { Link } from '@inertiajs/react'
import { useId, type ReactNode } from 'react'
import { ColorSwatches } from '@/components/event-plans/color-swatches'
import { daysBeforeLabel, SETTING_LABEL } from '@/components/event-plans/plan-labels'
import { clock } from '@/components/planner/plan-text'
import { FadeImage } from '@/components/public/fade-image'
import { SupplierCard } from '@/components/public/supplier-card'
import type { PlanContent, PlanPhoto } from '@/lib/event-plans'
import { IMAGE_SIZES } from '@/lib/format/image-sizes'
import { peso } from '@/lib/format/price'

type Level = 2 | 3

function Section({ title, level, note, children }: { title: string; level: Level; note?: string; children: ReactNode }) {
  const id = useId()
  const Heading = `h${level}` as const
  return (
    <section aria-labelledby={id} className="border-t border-border pt-8">
      <Heading id={id} className="text-xl font-semibold">{title}</Heading>
      {note && <p className="mt-1 text-sm text-muted-foreground">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="font-semibold break-words">{children}</dd></div>
}

/** Every photo stays the supplier's work: its business is named and linked wherever a plan shows it. */
const Credit = ({ photo }: { photo: PlanPhoto }) => (
  <Link href={`/suppliers/${photo.supplier.slug}`} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:underline">
    <span className="break-words">Photo by {photo.supplier.name}</span>
  </Link>
)

const Photo = ({ photo, sizes, eager, className }: { photo: PlanPhoto; sizes: string; eager?: boolean; className: string }) => (
  <FadeImage src={photo.url ?? undefined} srcSet={photo.srcset ?? undefined} sizes={sizes} alt={photo.alt_text || photo.caption || `Work by ${photo.supplier.name}`} loading={eager ? 'eager' : 'lazy'} decoding="async" className={className} />
)

/**
 * What a published version of a plan shows (WP-6.1), without its title and creator: the public page, the owner's
 * preview and the admin's review all use this, so what is checked is what is seen. `level` is the level of its headings.
 */
export function PlanContentView({ content, level = 2 }: { content: PlanContent; level?: Level }) {
  const Sub = `h${level + 1}` as 'h3' | 'h4'
  const tasks = new Map<string, PlanContent['tasks']>()
  for (const task of content.tasks) tasks.set(task.category, [...(tasks.get(task.category) ?? []), task])
  const budget = peso(content.budget_total)

  return (
    <div className="grid grid-cols-1 gap-8">
      {content.cover && (
        <figure>
          <Photo photo={content.cover} sizes={IMAGE_SIZES.viewer} eager className="max-h-[32rem] w-full rounded-xl object-cover" />
          <figcaption><Credit photo={content.cover} /></figcaption>
        </figure>
      )}
      {content.description && <p className="max-w-prose break-words whitespace-pre-line">{content.description}</p>}
      {(content.theme || content.style || content.setting || content.colors.length > 0 || content.guest_count !== null || budget) && (
        <dl className="grid gap-4 sm:grid-cols-3">
          {content.theme && <Fact label="Theme">{content.theme}</Fact>}
          {content.style && <Fact label="Style">{content.style}</Fact>}
          {content.setting && <Fact label="Setting">{SETTING_LABEL[content.setting]}</Fact>}
          {content.colors.length > 0 && <Fact label="Colors"><ColorSwatches colors={content.colors} /></Fact>}
          {content.guest_count !== null && <Fact label="Guests">{content.guest_count.toLocaleString('en-PH')}</Fact>}
          {budget && <Fact label="Planned budget">{budget}</Fact>}
        </dl>
      )}

      {tasks.size > 0 && (
        <Section title="Checklist" level={level} note={`${content.tasks.length} ${content.tasks.length === 1 ? 'task' : 'tasks'}`}>
          <div className="grid gap-6 md:grid-cols-2">
            {[...tasks].map(([category, items]) => (
              <div key={category} className="min-w-0">
                <Sub className="font-semibold break-words">{category}</Sub>
                <ul className="mt-2 divide-y divide-border border-y border-border text-sm">
                  {items.map((task, i) => (
                    <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2">
                      <span className="min-w-0 break-words">{task.title}</span>
                      {task.days_before !== null && <span className="text-muted-foreground">{daysBeforeLabel(task.days_before)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      )}

      {content.milestones.length > 0 && (
        <Section title="Timeline" level={level}>
          <ol className="divide-y divide-border border-y border-border text-sm">
            {content.milestones.map((date, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-x-4 py-2">
                <span className="min-w-0 break-words">{date.title}{date.kind === 'supplier_deadline' && <span className="text-muted-foreground"> · Supplier deadline</span>}</span>
                <span className="text-muted-foreground">{date.days_before === null ? 'No date set' : daysBeforeLabel(date.days_before)}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {content.run_sheet.length > 0 && (
        <Section title="Event day" level={level}>
          <ol className="divide-y divide-border border-y border-border text-sm">
            {content.run_sheet.map((entry, i) => (
              <li key={i} className="flex gap-x-4 py-2"><span className="w-28 shrink-0 text-muted-foreground tabular-nums">{clock(entry.starts_at)}{entry.is_next_day && ', next day'}</span><span className="min-w-0 break-words">{entry.title}</span></li>
            ))}
          </ol>
        </Section>
      )}

      {content.budget_items.length > 0 && (
        <Section title="Budget" level={level} note="What the creator set aside. These are not supplier prices.">
          <dl className="divide-y divide-border border-y border-border text-sm">
            {content.budget_items.map((item, i) => (
              <div key={i} className="flex flex-wrap justify-between gap-x-4 py-2">
                <dt className="min-w-0 break-words">{item.name}</dt>
                <dd className={item.planned_amount === null ? 'text-muted-foreground' : 'font-semibold tabular-nums'}>{peso(item.planned_amount) ?? 'No amount set'}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      {content.suppliers.length > 0 && (
        <Section title="Suppliers" level={level} note="Suppliers the creator considered, not bookings. Ask each one about your date and price.">
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {content.suppliers.map((row, i) => (
              <li key={i} className="grid min-w-0 grid-rows-[auto_1fr] gap-2">
                <p className="text-sm font-semibold">{row.category?.name ?? 'Supplier'}</p>
                {row.supplier
                  ? <SupplierCard supplier={row.supplier} level={level === 2 ? 3 : 4} />
                  : <p className="flex items-center justify-center rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">No longer available on foreventsPh</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {content.inspirations.length > 0 && (
        <Section title="Inspiration" level={level}>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
            {content.inspirations.map((entry, i) => (
              <li key={i} className="min-w-0">
                {entry.photo && <Photo photo={entry.photo} sizes={IMAGE_SIZES.grid} className="aspect-[4/3] w-full rounded-lg object-cover" />}
                <div className={entry.photo ? 'mt-2' : 'h-full rounded-lg bg-muted p-4'}>
                  {entry.title && <p className="text-sm font-medium break-words">{entry.title}</p>}
                  {entry.group && <p className="text-sm break-words text-muted-foreground">{entry.group}</p>}
                  {entry.photo && <Credit photo={entry.photo} />}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}
