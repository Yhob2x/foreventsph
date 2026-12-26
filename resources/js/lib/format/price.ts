// One price wording for supplier and public pages: "₱15,000", "From ₱15,000", "₱15,000 – ₱30,000 per event".
type Amount = string | number | null | undefined

const whole = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 })
const withCentavos = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', minimumFractionDigits: 2 })

/** What a price box accepts: "25000", "25,000", "₱25,000.50". Send it through cleanAmount first. */
export const AMOUNT_PATTERN = '\\s*₱?\\s*(\\d+|\\d{1,3}(,\\d{3})+)(\\.\\d{1,2})?\\s*'
export const AMOUNT_HINT = 'Enter an amount, for example 25,000'

/** "₱25,000" → "25000"; null when empty. */
export const cleanAmount = (value: string): string | null => value.replace(/[₱,\s]/g, '') || null

/** "25000" → "25,000" for a price box; text that is not an amount stays as typed. */
export function withCommas(value: string): string {
  const amount = cleanAmount(value) ?? ''
  return /^\d+(\.\d{1,2})?$/.test(amount) ? amount.replace(/\d(?=(\d{3})+(\.|$))/g, '$&,') : value
}

export const PRICE_ON_REQUEST = 'Price on request'

/** "₱15,000" (centavos shown only when present, e.g. "₱1,250.50"); null when there is no amount. */
export function peso(value: Amount): string | null {
  if (value === null || value === undefined || value === '') return null
  const amount = Number(value)
  return (Number.isInteger(amount) ? whole : withCentavos).format(amount)
}

/** "per_event" → "per event". */
export function priceUnitLabel(unit: string | null | undefined): string {
  return unit ? unit.replaceAll('_', ' ') : ''
}

function withUnit(text: string, unit: string | null | undefined) {
  const label = priceUnitLabel(unit)
  return label ? `${text} ${label}` : text
}

export function servicePrice(service: { price_from?: Amount; price_to?: Amount; price_unit?: string | null }): string {
  const from = peso(service.price_from)
  if (!from) return PRICE_ON_REQUEST
  const to = peso(service.price_to)
  return withUnit(to ? `${from} – ${to}` : `From ${from}`, service.price_unit)
}

/** " per head" for a menu package whose linked service is priced per head; never assumed. */
export function perHead(presentation: string | null | undefined, item: { price_type?: string | null; price_unit?: string | null }): string {
  return presentation === 'menu' && item.price_unit === 'per_head' && item.price_type !== 'on_request' ? ' per head' : ''
}

export function packagePrice(item: { price_type?: string | null; price_from?: Amount; price_to?: Amount }): string {
  const from = peso(item.price_from)
  const to = peso(item.price_to)
  if (item.price_type === 'on_request' || !from) return PRICE_ON_REQUEST
  if (item.price_type === 'range' && to) return `${from} – ${to}`
  if (item.price_type === 'fixed') return from
  return `From ${from}`
}
