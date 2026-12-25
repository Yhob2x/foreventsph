import { useId, useState, type PointerEvent } from 'react'

export type TrendPoint = { date: string; value: number }

const DAY = new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })
const day = (date: string) => DAY.format(new Date(`${date}T00:00:00+08:00`))

const W = 600
const H = 96

/**
 * One metric per day as a thin line (audit R9). One series per chart, so no legend; the brand teal marks the line,
 * text stays in text colors. A visible summary and a table of the non-zero days are the accessible version.
 */
export function DailyTrend({ label, unit, points }: { label: string; unit: string; points: TrendPoint[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const summaryId = useId()
  const total = points.reduce((sum, point) => sum + point.value, 0)

  if (points.length === 0 || total === 0) {
    return (
      <figure className="rounded-md border border-border p-4">
        <figcaption className="text-sm font-medium">{label} per day</figcaption>
        <p className="mt-2 text-sm text-muted-foreground">No data yet</p>
      </figure>
    )
  }

  const max = Math.max(...points.map((point) => point.value))
  const busiest = points.find((point) => point.value === max)!
  const step = points.length > 1 ? W / (points.length - 1) : 0
  const y = (value: number) => H - (value / max) * (H - 4) - 2
  const path = points.map((point, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ')
  const summary = `${total.toLocaleString('en-PH')} ${unit} in ${points.length} days. Busiest day: ${day(busiest.date)} with ${max.toLocaleString('en-PH')}.`
  const shown = hover === null ? null : points[hover]

  const read = ({ currentTarget, clientX }: PointerEvent<SVGSVGElement>) => {
    const { left, width } = currentTarget.getBoundingClientRect()
    setHover(Math.min(points.length - 1, Math.max(0, Math.round(((clientX - left) / width) * (points.length - 1)))))
  }

  return (
    <figure className="rounded-md border border-border p-4">
      <figcaption className="text-sm font-medium">{label} per day</figcaption>
      <p id={summaryId} className="mt-1 text-sm text-muted-foreground">{summary}</p>
      <p aria-hidden="true" className="mt-2 h-5 text-right text-sm tabular-nums">
        {shown ? `${day(shown.date)}: ${shown.value.toLocaleString('en-PH')} ${unit}` : ''}
      </p>
      <div className="relative">
        <span aria-hidden="true" className="absolute -top-5 left-0 text-xs text-muted-foreground tabular-nums">{max.toLocaleString('en-PH')}</span>
        <svg
          role="img"
          aria-labelledby={summaryId}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-24 w-full touch-pan-y overflow-visible"
          // A finger or mouse anywhere over the chart reads the nearest day.
          onPointerDown={(event) => read(event)}
          onPointerMove={(event) => read(event)}
          onPointerLeave={() => setHover(null)}
        >
          <line x1="0" x2={W} y1={H} y2={H} className="stroke-border" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {shown && hover !== null && (
            <line x1={hover * step} x2={hover * step} y1="0" y2={H} className="stroke-muted-foreground" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          )}
          <path d={path} fill="none" className="stroke-brand" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>{day(points[0].date)}</span>
          <span>{day(points[points.length - 1].date)}</span>
        </div>
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer py-3 text-muted-foreground">Show days with {unit}</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead><tr><th scope="col" className="font-medium">Day</th><th scope="col" className="text-right font-medium">{label}</th></tr></thead>
          <tbody>
            {points.filter((point) => point.value > 0).map((point) => (
              <tr key={point.date}><td>{day(point.date)}</td><td className="text-right">{point.value.toLocaleString('en-PH')}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
