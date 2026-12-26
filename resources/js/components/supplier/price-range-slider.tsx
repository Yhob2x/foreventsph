import { Slider } from 'radix-ui'
import { cleanAmount, peso, withCommas } from '@/lib/format/price'

const steps = (from: number, to: number, by: number) => Array.from({ length: (to - from) / by }, (_, i) => from + i * by)
/** Small steps for small prices: on an even scale ₱5,000 and ₱10,000 would sit on the same spot. */
const STOPS = [...steps(0, 10_000, 500), ...steps(10_000, 50_000, 1_000), ...steps(50_000, 200_000, 5_000), ...steps(200_000, 500_000, 10_000), 500_000]
const LAST = STOPS.length - 1

/** The highest stop at or under a typed amount; an empty or unreadable box rests at its own end. */
function stopFor(value: string, empty: number) {
  const amount = Number(cleanAmount(value) ?? NaN)
  return Number.isNaN(amount) ? empty : Math.max(0, STOPS.findLastIndex((stop) => stop <= amount))
}

/** Two handles over the two price boxes. The boxes keep the exact amounts, also those above the slider's end. */
export function PriceRangeSlider({ from, to, onChange }: { from: string; to: string; onChange: (change: { price_from?: string; price_to?: string }) => void }) {
  const low = stopFor(from, 0)
  const high = Math.max(low, stopFor(to, LAST))
  const handles = [
    { label: 'Starting price slider', typed: from },
    { label: 'Highest price slider', typed: to },
  ]

  return (
    <div className="grid gap-1">
      <Slider.Root
        className="relative mx-2.5 flex h-11 touch-none items-center select-none"
        max={LAST}
        minStepsBetweenThumbs={1}
        value={[low, high]}
        // Only the handle that moved changes its box, so an exact typed amount in the other one stays.
        onValueChange={([a, b]) => onChange({ ...(a !== low && { price_from: withCommas(String(STOPS[a])) }), ...(b !== high && { price_to: withCommas(String(STOPS[b])) }) })}
      >
        <Slider.Track className="relative h-1.5 grow rounded-full bg-border">
          <Slider.Range className="absolute h-full rounded-full bg-brand" />
        </Slider.Track>
        {handles.map(({ label, typed }) => (
          <Slider.Thumb
            key={label}
            aria-label={label}
            aria-valuetext={typed ? `₱${withCommas(typed)}` : 'Not set'}
            className="relative block size-5 cursor-grab rounded-full border-2 border-brand bg-background shadow-sm outline-none after:absolute after:-inset-3 focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
          />
        ))}
      </Slider.Root>
      <div className="flex justify-between text-xs text-muted-foreground" aria-hidden="true">
        <span>{peso(0)}</span>
        <span>{peso(STOPS[LAST])}+</span>
      </div>
    </div>
  )
}
