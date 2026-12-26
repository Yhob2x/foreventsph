/** Seconds as "45 min", "3.5 h" or "2 days": enough to compare averages. */
export function duration(seconds: number): string {
  const tenth = (value: number) => Math.round(value * 10) / 10
  if (seconds < 60) return 'Under 1 min'
  if (seconds < 3570) return `${Math.round(seconds / 60)} min`
  if (seconds < 47.95 * 3600) return `${tenth(seconds / 3600)} h`
  return `${tenth(seconds / 86400)} days`
}
