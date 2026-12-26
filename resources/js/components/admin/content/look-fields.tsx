import { useId } from 'react'
import { controlClass } from '@/components/admin/control-class'
import type { ContentOptions } from '@/lib/admin/content-api'
import { cn } from '@/lib/utils'

type Look = { palette: string; typography: string; hidden: string[] }

/** Colors, type and optional parts, of a post or of a template. */
export function LookFields({ options, layout, look, onChange, stats }: {
  options: ContentOptions; layout: string; look: Look; onChange: (changes: Partial<Look>) => void; /** Figures of a statistics post, each of which can be hidden. */ stats?: { key: string; label: string }[]
}) {
  const name = useId()
  const sections = [...(options.layouts.find(({ key }) => key === layout)?.sections ?? []), ...(stats ?? [])]
  return (
    <div className="grid gap-4">
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-medium">Colors</legend>
        <div className="flex flex-wrap gap-2">
          {options.palettes.map((item) => (
            <label key={item.key} className={cn(
              'relative flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
              item.key === look.palette ? 'border-primary bg-brand-subtle ring-1 ring-primary' : 'border-border hover:bg-muted',
            )}>
              <input type="radio" name={name} checked={item.key === look.palette} onChange={() => onChange({ palette: item.key })} className="sr-only" />
              <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full border border-border text-xs font-bold" style={{ background: item.paper, color: item.accent }}>A</span>
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium">Type</span>
        <select value={look.typography} onChange={(event) => onChange({ typography: event.target.value })} className={controlClass}>
          {options.typography.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
      </label>
      {sections.length > 0 && (
        <fieldset className="min-w-0">
          <legend className="mb-1 text-sm font-medium">Show</legend>
          {sections.map((item) => (
            <label key={item.key} className="flex min-h-11 items-center gap-2 text-sm md:min-h-9">
              <input type="checkbox" checked={!look.hidden.includes(item.key)} className="size-4 accent-brand"
                onChange={(event) => onChange({ hidden: event.target.checked ? look.hidden.filter((key) => key !== item.key) : [...look.hidden, item.key] })} />
              <span>{item.label}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  )
}
