import { useState, type ReactNode } from 'react'
import { ReasonDialog } from '@/components/admin/reason-dialog'
import { Button } from '@/components/ui/button'
import type { ContentFacts, ContentFilters, ContentMethodology } from '@/lib/admin/content-api'
import { formatDateTime } from '@/lib/admin/format'

const shown = (value: number | string | null) => (typeof value === 'number' ? value.toLocaleString('en-PH') : value ?? '')

function Lines({ items }: { items: { name: string; value: number | string | null }[] }) {
  return <ul className="grid gap-1">{items.map((item) => <li key={item.name} className="flex justify-between gap-4"><span className="min-w-0 break-words">{item.name}</span><span className="tabular-nums">{shown(item.value)}</span></li>)}</ul>
}

/** The names and figures of a post, as text. With `onLeaveOut` an admin can take a business out of a ranking, with a reason. */
export function FactsList({ facts, onLeaveOut }: { facts: ContentFacts; onLeaveOut?: (supplier: string, reason: string) => void }) {
  const [asking, setAsking] = useState<{ supplier: string; name: string } | null>(null)
  const { supplier } = facts
  return (
    <div className="grid gap-3 text-sm">
      {facts.entries && (
        <ol className="grid divide-y divide-border rounded-lg border border-border">
          {facts.entries.map((entry) => (
            <li key={entry.place} className="flex items-center gap-3 px-3 py-2">
              {facts.ordered && <span className="w-6 shrink-0 font-semibold tabular-nums">{entry.place}</span>}
              <span className="min-w-0 flex-1"><span className="block font-medium break-words">{entry.name}</span><span className="text-muted-foreground">{[entry.category, entry.town].filter(Boolean).join(' · ')}</span></span>
              {onLeaveOut && entry.supplier && <Button size="sm" variant="outline" className="h-11 md:h-8" aria-label={`Leave out ${entry.name}`} onClick={() => setAsking({ supplier: entry.supplier!, name: entry.name })}>Leave out</Button>}
            </li>
          ))}
        </ol>
      )}
      {facts.stats && (
        <dl className="grid gap-3 sm:grid-cols-2">
          {facts.stats.map((stat) => (
            <div key={stat.key} className="rounded-lg border border-border p-3">
              <dt className="text-muted-foreground">{stat.label}</dt>
              <dd className="mt-1">{stat.rows.length ? <Lines items={stat.rows} /> : <span className="text-xl font-semibold tabular-nums">{shown(stat.value)}</span>}</dd>
            </div>
          ))}
        </dl>
      )}
      {supplier && (
        <div className="grid gap-1 rounded-lg border border-border p-3">
          <p className="font-medium">{supplier.name}</p>
          <p className="text-muted-foreground">{[supplier.category, supplier.town].filter(Boolean).join(' · ')}</p>
          {facts.item && <p>{facts.item}</p>}
          {supplier.intro && <p>“{supplier.intro}”</p>}
          {supplier.services.length > 0 && <p>Services: {supplier.services.join(', ')}</p>}
        </div>
      )}
      {facts.count !== undefined && (
        <div className="grid gap-2 rounded-lg border border-border p-3">
          <p><span className="font-medium">{facts.name}:</span> {facts.count.toLocaleString('en-PH')} published {facts.count === 1 ? 'supplier' : 'suppliers'}</p>
          {!!facts.lines?.length && <Lines items={facts.lines} />}
        </div>
      )}
      {facts.figure && <p className="rounded-lg border border-border p-3"><span className="text-xl font-semibold tabular-nums">{shown(facts.figure.value)}</span> {facts.figure.label.toLowerCase()}</p>}
      {facts.basis && <p className="text-muted-foreground">On the picture: “{facts.basis}”</p>}
      <ReasonDialog
        open={!!asking} title={`Leave out ${asking?.name ?? ''}?`} description="Only in this post. The reason is kept with the calculation, and the next one on the list moves up."
        label="Reason" maxLength={200} confirmLabel="Leave out" pending={false} error={null}
        onConfirm={(reason) => { onLeaveOut?.(asking!.supplier, reason); setAsking(null) }} onClose={() => setAsking(null)}
      />
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="font-medium">{label}</dt><dd className="mt-0.5 break-words text-muted-foreground">{children}</dd></div>
}

/** How the figures were counted. For admins; the short version is on the picture. */
export function Methodology({ methodology: item }: { methodology: ContentMethodology }) {
  return (
    <details className="rounded-lg border border-border text-sm">
      <summary className="min-h-11 cursor-pointer px-4 py-3 font-medium">How this was counted</summary>
      <dl className="grid gap-3 border-t border-border p-4">
        <Line label="Counted by">{item.metric}</Line>
        {item.period && <Line label="Period">{item.period.label}</Line>}
        {item.compared !== undefined && <Line label="Compared">{item.compared.toLocaleString('en-PH')}</Line>}
        {(item.location || item.category) && <Line label="Only">{[item.category, item.location].filter(Boolean).join(', ')}</Line>}
        {item.source && <Line label="Source">{item.source}</Line>}
        {item.calculation && <Line label="Calculation">{item.calculation}</Line>}
        {!!item.rules?.length && <Line label="Rules"><ul className="list-disc pl-5">{item.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul></Line>}
        {item.tie_break && <Line label="Equal numbers">{item.tie_break}</Line>}
        {!!item.left_out?.length && <Line label="Left out by an admin"><ul className="list-disc pl-5">{item.left_out.map((row) => <li key={row.name}>{row.name}: {row.reason}</li>)}</ul></Line>}
        {!!item.record?.length && (
          <Line label="Numbers">
            <ul className="mt-1 grid gap-1">
              {item.record.map((row) => (
                <li key={`${row.place}-${row.name}`} className="flex justify-between gap-4">
                  <span className="min-w-0 break-words">{row.place ? `${row.place}. ` : ''}{row.name}</span>
                  <span className="shrink-0 tabular-nums">{shown(row.value)}{row.previous !== undefined && ` (before: ${shown(row.previous)})`}</span>
                </li>
              ))}
            </ul>
          </Line>
        )}
        {item.figures?.map((figure) => <Line key={figure.key} label={`${figure.label}${figure.value === null ? '' : `: ${shown(figure.value)}`}`}>{figure.definition} Period: {figure.period}. Source: {figure.source}. Read {formatDateTime(figure.updated_at)}.</Line>)}
        {!!item.hidden?.length && <Line label="Not shown, too little data">{item.hidden.map((row) => row.label).join(', ')}</Line>}
        <Line label="Read on">{formatDateTime(item.generated_at)}</Line>
      </dl>
    </details>
  )
}

/** Businesses taken out of this ranking, with a way back. */
export function LeftOut({ methodology, filters, onChange }: { methodology?: ContentMethodology; filters: ContentFilters; onChange: (filters: ContentFilters) => void }) {
  if (!filters.left_out?.length) return null
  return (
    <ul className="grid gap-2 text-sm">
      {filters.left_out.map((row, i) => (
        <li key={row.supplier} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
          <span className="min-w-0 break-words">Left out: {methodology?.left_out?.[i]?.name ?? 'one business'}. {row.reason}</span>
          <Button size="sm" variant="outline" className="h-11 md:h-8" onClick={() => onChange({ ...filters, left_out: filters.left_out!.filter((other) => other !== row) })}>Bring back</Button>
        </li>
      ))}
    </ul>
  )
}
