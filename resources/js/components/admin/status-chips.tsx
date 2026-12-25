import { chipClass } from '@/components/ui/chip'

type Props<T extends string> = { label: string; value: string; options: readonly (readonly [value: T, label: string])[]; onChange: (value: T) => void }

/** One choice out of a few, all visible: the status filter above an admin list. */
export function StatusChips<T extends string>({ label, value, options, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} className={chipClass(value === key)} onClick={() => onChange(key)}>{text}</button>
      ))}
    </div>
  )
}
