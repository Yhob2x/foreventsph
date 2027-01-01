import { useEffect, type RefObject } from 'react'
import type { ApiError } from '@/lib/api'
import type { PlanDetails } from '@/lib/event-plans'
import { cleanAmount } from '@/lib/format/price'

/** The scroll margin keeps the label above the box in view when the browser goes to a box that needs an answer. */
export const fieldClass = 'mt-1 min-h-11 scroll-mt-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base font-normal outline-none sm:text-sm focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive'
export const labelClass = 'block text-sm font-medium'

export type EventFieldValues = Pick<PlanDetails, 'event_date' | 'event_time' | 'location' | 'guest_count' | 'budget_total'>
export type StyleFieldValues = Pick<PlanDetails, 'theme' | 'style' | 'setting' | 'colors'>
export type FieldErrors = Record<string, string | undefined>

/** The first message per field of a 422 answer; empty for any other error. */
export function fieldErrors(error: ApiError | null): FieldErrors {
  if (error?.status !== 422 || !error.details || typeof error.details !== 'object') return {}
  return Object.fromEntries(Object.entries(error.details as Record<string, unknown>).map(([key, messages]) => [key, Array.isArray(messages) ? String(messages[0]) : undefined]))
}

/** Today in Manila as YYYY-MM-DD, whatever the device's time zone. */
export const manilaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date())

/** The values of PrivateFields in a submitted form. */
export const readPrivateFields = (form: FormData): Pick<PlanDetails, 'venue_name' | 'is_date_confirmed' | 'is_budget_flexible'> => ({
  venue_name: String(form.get('venue_name') ?? '').trim() || null,
  is_date_confirmed: !!form.get('event_date') && form.has('is_date_confirmed'),
  is_budget_flexible: form.has('is_budget_flexible'),
})

/** The values of StyleFields in a submitted form. */
export function readStyleFields(form: FormData): StyleFieldValues {
  const value = (key: string) => String(form.get(key) ?? '').trim() || null
  return { theme: value('theme'), style: value('style'), setting: value('setting') as StyleFieldValues['setting'], colors: [...new Set(form.getAll('colors').map(String))] }
}

/** The values of EventFields in a submitted form; an empty box is null. */
export function readEventFields(form: FormData): EventFieldValues {
  const value = (key: string) => String(form.get(key) ?? '').trim()
  return {
    event_date: value('event_date') || null,
    event_time: value('event_time') || null,
    location: value('location') || null,
    guest_count: value('guest_count') ? Number(value('guest_count')) : null,
    budget_total: cleanAmount(value('budget_total')),
  }
}

/** After a refused save the submit button was disabled and lost the focus: go to the first wrong box, or back to the button. */
export function useFocusError(form: RefObject<HTMLFormElement | null>, error: unknown) {
  useEffect(() => {
    if (error) (form.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form.current?.querySelector<HTMLElement>('[type="submit"]'))?.focus()
  }, [form, error])
}
