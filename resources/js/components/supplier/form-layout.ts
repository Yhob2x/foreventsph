/** Shared look of the service and package forms. content-start: beside a taller field, the label stays at the top of its row. A required field gets a * after its label. */
export const fieldBox = "grid content-start gap-2 has-required:[&>label]:after:-ml-1 has-required:[&>label]:after:content-['*']"
export const formDialog = 'scroll-pb-24 sm:max-w-xl'
/** Cancel and Save stay in view while a long form scrolls. */
export const formFooter = 'sticky -bottom-4 z-10 flex-row bg-popover *:h-11 *:flex-1 sm:*:flex-none'

export const PRICE_UNITS = [
  ['per_event', 'Per event'], ['per_hour', 'Per hour'], ['per_day', 'Per day'], ['per_head', 'Per person (per head)'],
  ['per_item', 'Per item'], ['per_set', 'Per set'], ['per_trip', 'Per trip'],
] as const
