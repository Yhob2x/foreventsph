/** The colors of an event. The code is read out, because a color alone says nothing to a screen reader. */
export function ColorSwatches({ colors }: { colors: string[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {colors.map((color) => <li key={color} title={color} className="size-8 rounded-full border border-border" style={{ backgroundColor: color }}><span className="sr-only">{color}</span></li>)}
    </ul>
  )
}
