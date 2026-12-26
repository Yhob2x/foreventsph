import { cn } from 'cn'
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, PlusIcon } from 'dafyn'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { Input } from '@/components/ui/input'

const MAX = 30 // same as the API
const iconButton = 'size-11 shrink-0 sm:size-9'

/** A list of short lines to add, edit, reorder and remove, with suggestions to tap. */
export function LineList({ id, label, itemLabel, value, suggestions, placeholder, onChange }: {
  id: string
  label: string
  itemLabel: string
  value: string[]
  suggestions: string[]
  placeholder?: string
  onChange: (value: string[]) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  // The control to focus once the changed list is drawn, so the keyboard never falls out of the form.
  const next = useRef<string | null>(null)
  useEffect(() => {
    if (next.current === null) return
    const target = list.current?.querySelector<HTMLElement>(`[data-line="${next.current}"]:not(:disabled)`)
    next.current = null
    target?.focus()
  }, [value])

  const change = (lines: string[], focus: string | null = null) => {
    next.current = focus
    onChange(lines.slice(0, MAX))
  }
  const insert = (at: number, lines: string[] = ['']) => change([...value.slice(0, at), ...lines, ...value.slice(at)], `text-${at + lines.length - 1}`)
  const move = (from: number, to: number, control: 'up' | 'down') => {
    const lines = [...value]
    lines.splice(to, 0, ...lines.splice(from, 1))
    // At the end of the list that button is off, so the line itself takes the focus.
    change(lines, to === 0 || to === lines.length - 1 ? `text-${to}` : `${control}-${to}`)
  }
  const written = value.map((line) => line.trim())

  return (
    <div ref={list} role="group" aria-labelledby={`${id}-label`} className="grid gap-2">
      <p id={`${id}-label`} className="text-sm font-medium">{label}</p>
      {value.length > 0 && (
        <ol className="grid gap-2">
          {value.map((line, i) => (
            <li key={i} className="flex items-center gap-1">
              <Input
                data-line={`text-${i}`} aria-label={`${itemLabel} ${i + 1}`} maxLength={120} value={line} placeholder={placeholder}
                onChange={(event) => change(value.map((old, at) => (at === i ? event.target.value : old)))}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                  event.preventDefault() // Enter goes to the next line, it does not save the package
                  if (value.length < MAX && line.trim()) insert(i + 1)
                }}
                onPaste={(event) => {
                  const lines = event.clipboardData.getData('text').split(/\r?\n/).map((one) => one.replace(/^[-•*]\s*/, '').trim().slice(0, 120)).filter(Boolean)
                  if (lines.length < 2) return
                  event.preventDefault()
                  change([...value.slice(0, i), ...(line.trim() ? [line] : []), ...lines, ...value.slice(i + 1)])
                }}
              />
              <Button type="button" variant="ghost" className={iconButton} data-line={`up-${i}`} disabled={i === 0} aria-label={`Move ${line.trim() || `${itemLabel} ${i + 1}`} up`} onClick={() => move(i, i - 1, 'up')}><ChevronUpIcon aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" className={cn(iconButton, 'max-sm:hidden')} data-line={`down-${i}`} disabled={i === value.length - 1} aria-label={`Move ${line.trim() || `${itemLabel} ${i + 1}`} down`} onClick={() => move(i, i + 1, 'down')}><ChevronDownIcon aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" className={iconButton} aria-label={`Remove ${line.trim() || `${itemLabel} ${i + 1}`}`} onClick={() => change(value.filter((_, at) => at !== i), value.length > 1 ? `text-${Math.max(0, i - 1)}` : 'add')}><CloseIcon aria-hidden="true" /></Button>
            </li>
          ))}
        </ol>
      )}
      <Button type="button" variant="outline" className="h-11 justify-self-start px-4" data-line="add" disabled={value.length >= MAX} onClick={() => insert(value.length)}><PlusIcon aria-hidden="true" />Add {itemLabel.toLowerCase()}</Button>
      {suggestions.length > 0 && <>
        <p id={`${id}-ideas`} className="mt-1 text-xs text-muted-foreground">Suggestions. Tap to add or remove.</p>
        <div role="group" aria-labelledby={`${id}-ideas`} className="flex flex-wrap gap-2">
          {suggestions.map((item) => {
            const added = written.includes(item)
            return (
              <button key={item} type="button" aria-pressed={added} disabled={!added && value.length >= MAX}
                className={cn(chipClass(false), 'gap-1 px-3 font-medium disabled:opacity-50 sm:min-h-9 [&_svg]:size-4', added && 'border-brand bg-brand-subtle text-brand-strong hover:bg-brand-subtle')}
                onClick={() => change(added ? value.filter((line) => line.trim() !== item) : [...value.filter((line) => line.trim()), item])}>
                {added ? <CheckIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}{item}
              </button>
            )
          })}
        </div>
      </>}
    </div>
  )
}
