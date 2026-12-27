/** Days in a row as one line: a week off is one thing to read and to remove. */
export function dateRanges(dates: string[]): { from: string; to: string }[] {
  const ranges: { from: string; to: string }[] = []
  for (const date of dates) {
    const last = ranges.at(-1)
    if (last && Date.parse(date) - Date.parse(last.to) === 86_400_000) last.to = date
    else ranges.push({ from: date, to: date })
  }
  return ranges
}
