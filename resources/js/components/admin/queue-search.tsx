import { useEffect, useRef } from 'react'
import { Input } from '@/components/ui/input'

/** A search box that asks once typing pauses, so a name is one request instead of one per letter. */
export function QueueSearch({ value, onSearch }: { value: string; onSearch: (text: string) => void }) {
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => clearTimeout(typing.current), [])
  // Another control cleared the search. While typing, the text on screen is newer than `value`.
  useEffect(() => { if (input.current && document.activeElement !== input.current) input.current.value = value }, [value])
  return (
    <Input
      ref={input}
      type="search"
      maxLength={100}
      className="h-11"
      defaultValue={value}
      onChange={(event) => {
        const text = event.target.value.trim()
        clearTimeout(typing.current)
        typing.current = setTimeout(() => onSearch(text), 250)
      }}
    />
  )
}
