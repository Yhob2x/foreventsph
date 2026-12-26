import { cn } from 'cn'
import { CheckIcon, PlusIcon } from 'dafyn'
import { useState } from 'react'
import { chipClass } from '@/components/ui/chip'
import type { PackageStarter } from '@/lib/supplier/package-starters'

type Texts = { name: string; description: string; inclusions: string }
const linesOf = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

/** Fills a new package from an example. What the supplier typed always stays. */
export function PackageStarters({ starters, value, onChange }: { starters: PackageStarter[]; value: Texts; onChange: (texts: Texts) => void }) {
  const [filled, setFilled] = useState<Texts>({ name: '', description: '', inclusions: '' })
  const free = (key: keyof Texts) => !value[key].trim() || value[key] === filled[key]
  if (starters.length === 0 || (!free('description') && !free('inclusions'))) return null

  const fill = (starter: PackageStarter) => {
    const example = { name: starter.name, description: starter.description, inclusions: starter.items.join('\n') }
    setFilled(example)
    onChange({
      name: free('name') ? example.name : value.name,
      description: free('description') ? example.description : value.description,
      inclusions: free('inclusions') ? example.inclusions : value.inclusions,
    })
  }

  return (
    <div role="group" aria-labelledby="package-starters" className="grid gap-2 rounded-lg bg-brand-subtle p-3">
      <p id="package-starters" className="text-sm font-medium">Start from an example</p>
      <div className="flex flex-wrap gap-2">
        {starters.map((starter) => <button key={starter.name} type="button" className={chipClass(false)} onClick={() => fill(starter)}>{starter.name}</button>)}
      </div>
      <p className="text-xs text-muted-foreground">It fills the empty boxes. Change the text and keep only what you really offer. You set the price.</p>
    </div>
  )
}

/** Common inclusions: tap to add a line, tap again to remove it. */
export function InclusionSuggestions({ starters, value, onChange }: { starters: PackageStarter[]; value: string; onChange: (value: string) => void }) {
  const items = [...new Set(starters.flatMap((starter) => starter.items))]
  if (items.length === 0) return null
  const lines = linesOf(value)

  return (
    <div role="group" aria-labelledby="package-inclusion-ideas" className="grid gap-2">
      <p id="package-inclusion-ideas" className="text-xs text-muted-foreground">Tap to add or remove</p>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const added = lines.includes(item)
          return <button key={item} type="button" aria-pressed={added} className={cn(chipClass(false), 'gap-1 px-3 font-medium sm:min-h-9 [&_svg]:size-4', added && 'border-brand bg-brand-subtle text-brand-strong hover:bg-brand-subtle')} onClick={() => onChange((added ? lines.filter((line) => line !== item) : [...lines, item]).join('\n'))}>{added ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}{item}</button>
        })}
      </div>
    </div>
  )
}
