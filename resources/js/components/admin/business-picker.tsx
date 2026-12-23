import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { FormAlert } from '@/components/auth/form-alert'
import { FormField } from '@/components/auth/form-field'
import { Button } from '@/components/ui/button'
import { toApiError } from '@/lib/api'
import { searchSuppliers } from '@/lib/admin/messages-api'

export type PickedBusiness = { slug: string; name: string }

/** Finds one business by name, so nobody has to know its address. */
export function BusinessPicker({ id, value, onChange }: { id: string; value: PickedBusiness | null; onChange: (business: PickedBusiness | null) => void }) {
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 250)
    return () => clearTimeout(timer)
  }, [text])
  const matches = useQuery({ queryKey: ['admin', 'supplier-messages', 'search', query], queryFn: () => searchSuppliers(query), enabled: value === null && query.length >= 2 })
  // The list and the Change button replace each other, so the focus goes along.
  const box = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  useEffect(() => {
    if (!moved.current) return
    moved.current = false
    box.current?.querySelector<HTMLElement>('input, button')?.focus()
  }, [value])
  const pick = (business: PickedBusiness | null) => {
    moved.current = true
    setText('')
    setQuery('')
    onChange(business)
  }

  if (value) {
    return (
      <div ref={box} className="grid content-start gap-1.5 text-sm">
        <span className="font-medium">Business</span>
        <p className="flex min-h-11 flex-wrap items-center gap-3">
          <span className="font-semibold break-words">{value.name}</span>
          <Button type="button" size="sm" variant="outline" className="h-11 md:h-9" aria-label={`Change business, now ${value.name}`} onClick={() => pick(null)}>Change</Button>
        </p>
      </div>
    )
  }
  return (
    <div ref={box} className="grid content-start gap-2">
      <FormField id={id} label="Find business" type="search" maxLength={100} autoComplete="off" hint="Type at least 2 letters of its name, then choose it." value={text} onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} />
      {matches.isError && <FormAlert error={toApiError(matches.error)} onRetry={() => void matches.refetch()} />}
      {matches.data?.length === 0 && <p role="status" className="text-sm text-muted-foreground">No business matches.</p>}
      {matches.data && matches.data.length > 0 && (
        <ul aria-label="Matching businesses" className="grid gap-1">
          {matches.data.map((business) => (
            <li key={business.id}>
              <Button type="button" variant="outline" className="h-auto min-h-11 w-full justify-start rounded-lg py-2 text-left whitespace-normal" onClick={() => pick(business)}>
                <span className="min-w-0">
                  <span className="block font-semibold break-words">{business.name}</span>
                  <span className="block text-xs font-normal break-all text-muted-foreground">/suppliers/{business.slug}</span>
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
