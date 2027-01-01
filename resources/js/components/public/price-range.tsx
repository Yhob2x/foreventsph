import { Slider } from 'radix-ui'
import { useState } from 'react'
import { cleanAmount, peso, priceRangeLabel } from '@/lib/format/price'
import { cn } from '@/lib/utils'

/** Steps grow with the price, so a small budget is as easy to set as a large one. Both ends mean "no limit". */
const STOPS = [0, 500, 1_000, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 20_000, 30_000, 50_000, 75_000, 100_000, 150_000, 200_000]
const LAST = STOPS.length - 1

/** The step nearest to an amount from the address, which may lie between two steps. */
const stepOf = (amount: string, empty: number) =>
  amount === '' || !Number.isFinite(Number(amount)) ? empty : STOPS.reduce((best, stop, at) => (Math.abs(stop - Number(amount)) < Math.abs(STOPS[best] - Number(amount)) ? at : best), 0)

/**
 * Price filter as a slider, with the two amounts below it as text that can be edited. Applies when a handle is let go,
 * and on Enter or on leaving a text, not while it changes.
 */
export function PriceRange({ min, max, onChange }: { min: string; max: string; onChange: (range: { min_price: string; max_price: string }) => void }) {
  const saved = [stepOf(min, 0), stepOf(max, LAST)]
  const [steps, setSteps] = useState(saved)
  // The filter also changes elsewhere: its chip, "Clear filters", the Back button.
  const [shown, setShown] = useState({ min, max })
  // What is being typed, until it is applied.
  const [typed, setTyped] = useState<{ min?: string; max?: string }>({})
  const [error, setError] = useState<{ on: 'min' | 'max'; text: string } | null>(null)
  if (shown.min !== min || shown.max !== max) {
    setShown({ min, max })
    setSteps(saved)
    setTyped({ min: shown.min === min ? typed.min : undefined, max: shown.max === max ? typed.max : undefined })
    setError(null)
  }
  // A handle that did not move keeps the exact amount from the address.
  const range = ([low, high]: number[]) => ({
    min_price: low === saved[0] ? min : low === 0 ? '' : String(STOPS[low]),
    max_price: high === saved[1] ? max : high === LAST ? '' : String(STOPS[high]),
  })
  const { min_price, max_price } = range(steps)
  const words = priceRangeLabel(min_price, max_price) ?? 'Any price'
  const amounts = { min: min_price, max: max_price }

  const applyTyped = () => {
    const next = { min: typed.min === undefined ? min : (cleanAmount(typed.min) ?? ''), max: typed.max === undefined ? max : (cleanAmount(typed.max) ?? '') }
    const wrong = (['min', 'max'] as const).find((key) => next[key] !== '' && !/^\d{1,10}(\.\d+)?$/.test(next[key]))
    if (wrong) return setError({ on: wrong, text: 'Enter a number, e.g. 5000' })
    if (next.min && next.max && Number(next.min) > Number(next.max)) return setError({ on: typed.max === undefined ? 'min' : 'max', text: 'The highest price must not be below the lowest.' })
    setError(null)
    if (next.min === min && next.max === max) setTyped({})
    else onChange({ min_price: next.min, max_price: next.max })
  }
  return (
    <>
      <Slider.Root
        value={steps}
        max={LAST}
        minStepsBetweenThumbs={1}
        onValueChange={(next) => { setSteps(next); setTyped({}); setError(null) }}
        onValueCommit={(next) => onChange(range(next))}
        className="relative mx-2.5 flex h-11 cursor-pointer touch-pan-y items-center select-none"
      >
        <Slider.Track className="relative h-1.5 w-full rounded-full bg-border">
          <Slider.Range className="absolute h-full rounded-full bg-brand" />
        </Slider.Track>
        {['Lowest price', 'Highest price'].map((label) => (
          <Slider.Thumb key={label} aria-label={label} aria-valuetext={words} className="relative block size-5 rounded-full border-2 border-brand bg-white shadow-sm after:absolute after:-inset-3" />
        ))}
      </Slider.Root>
      <div className="flex items-center gap-2">
        {([['min', 'Lowest price in pesos', 'No minimum'], ['max', 'Highest price in pesos', 'No maximum']] as const).map(([key, label, none]) => (
          <input
            key={key}
            aria-label={label}
            inputMode="decimal"
            autoComplete="off"
            value={typed[key] ?? peso(amounts[key]) ?? ''}
            placeholder={none}
            aria-invalid={error?.on === key || undefined}
            aria-describedby={error?.on === key ? 'filter-price-error' : undefined}
            onChange={(event) => setTyped({ ...typed, [key]: event.target.value })}
            onFocus={(event) => event.target.select()}
            onBlur={applyTyped}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applyTyped()
            }}
            className={cn('h-11 w-full min-w-0 rounded-lg border border-transparent bg-muted px-3 text-base font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground hover:border-input focus:border-ring focus:bg-white focus:ring-1 focus:ring-ring aria-invalid:border-destructive', key === 'max' && 'text-right')}
          />
        ))}
      </div>
      {error && <p id="filter-price-error" role="alert" className="mt-1 text-sm text-destructive">{error.text}</p>}
    </>
  )
}
