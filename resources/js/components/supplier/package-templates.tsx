import { Optional } from '@/components/ui/label-text'
import { useState } from 'react'
import { chipClass } from '@/components/ui/chip'
import type { PackageTemplate } from '@/lib/supplier/package-templates'

/** What a template can fill in. */
export type Filled = { name: string; description: string; inclusions: string[]; price_unit: string }
const EMPTY: Filled = { name: '', description: '', inclusions: [], price_unit: '' }
const KEYS = Object.keys(EMPTY) as (keyof Filled)[]
const LABEL: Record<keyof Filled, string> = { name: 'name', description: 'description', inclusions: 'list of what is included', price_unit: 'price basis' }

const text = (value: string | string[]) => (Array.isArray(value) ? value.map((line) => line.trim()).filter(Boolean).join('\n') : value.trim())

/**
 * Starts a package from an example. It fills boxes that are empty or still hold an earlier example. What the supplier
 * wrote stays, until they press Replace.
 */
export function PackageTemplates({ templates, value, onChange }: { templates: PackageTemplate[]; value: Filled; onChange: (filled: Filled) => void }) {
  const [last, setLast] = useState<Filled>(EMPTY)
  const [picked, setPicked] = useState<string | null>(null)
  const [kept, setKept] = useState<(keyof Filled)[]>([])

  const pick = (template: PackageTemplate | null) => {
    const next: Filled = template === null ? EMPTY : { name: template.name, description: template.description, inclusions: template.inclusions, price_unit: template.priceUnit ?? '' }
    const own = KEYS.filter((key) => text(value[key]) !== '' && text(value[key]) !== text(last[key]) && text(value[key]) !== text(next[key]))
    setLast(next)
    setPicked(template?.label ?? '')
    setKept(own)
    onChange({ ...next, ...Object.fromEntries(own.map((key) => [key, value[key]])) })
  }

  return (
    <div role="group" aria-labelledby="package-templates" className="grid gap-2 rounded-lg bg-brand-subtle p-3">
      <p id="package-templates" className="text-sm font-medium">Start from an example <Optional /></p>
      <div className="flex flex-wrap gap-2">
        {templates.map((template) => <button key={template.label} type="button" aria-pressed={picked === template.label} className={chipClass(picked === template.label)} onClick={() => pick(template)}>{template.label}</button>)}
        <button type="button" aria-pressed={picked === ''} className={chipClass(picked === '')} onClick={() => pick(null)}>Blank package</button>
      </div>
      <div role="status" className="text-xs text-muted-foreground">
        {kept.length > 0 ? (
          <p className="text-sm text-foreground">
            We kept your own {new Intl.ListFormat('en', { type: 'conjunction' }).format(kept.map((key) => LABEL[key]))}.{' '}
            <button type="button" className="inline-flex min-h-11 items-center font-semibold text-brand-strong underline sm:min-h-8" onClick={() => { onChange({ ...value, ...Object.fromEntries(kept.map((key) => [key, last[key]])) }); setKept([]) }}>
              {picked === '' ? 'Clear it too' : 'Replace with the example'}
            </button>
          </p>
        ) : <p>You can change everything after. Keep only what you really offer, and set your own price.</p>}
      </div>
    </div>
  )
}
