/** "14:30" as "2:30 PM". */
export const clock = (time: string) => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(`2000-01-01T${time}:00`))

/** A date as text with the start time behind it, when there is one. Either may be missing. */
export const withTime = (date: string | null | undefined, time: string | null | undefined) => [date, time && clock(time)].filter(Boolean).join(', ')
