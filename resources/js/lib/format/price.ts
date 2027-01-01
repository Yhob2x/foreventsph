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

/** A saved "25000.00" as a price box shows it: "25,000". */
export const savedAmount = (value: string | null | undefined) => withCommas(value?.replace(/\.00$/, '') ?? '')

/** Shown under the highest price, and stops the save, when it is below the starting price. */
export const upperPriceError = ({ price_from, price_to }: { price_from: string; price_to: string }) =>
  Number(cleanAmount(price_to) ?? NaN) < Number(cleanAmount(price_from) ?? NaN) ? 'The highest price must not be lower than the starting price.' : ''

export const PRICE_ON_REQUEST = 'Price on request'

/** "₱15,000" (centavos shown only when present, e.g. "₱1,250.50"); null when there is no amount. */
export function peso(value: Amount): string | null {
  if (value === null || value === undefined || value === '') return null
  const amount = Number(value)
  return (Number.isInteger(amount) ? whole : withCentavos).format(amount)
}

/** "₱5,000 – ₱20,000", "₱5,000 and up", "Up to ₱20,000"; null without a limit. */
export const priceRangeLabel = (min: Amount, max: Amount): string | null =>
  min && max ? `${peso(min)} – ${peso(max)}` : min ? `${peso(min)} and up` : max ? `Up to ${peso(max)}` : null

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

/** " per head" for a menu package whose linked service is priced per head; never assumed. A basis on the package itself wins (packagePrice). */
export function perHead(presentation: string | null | undefined, item: { price_type?: string | null; price_unit?: string | null; price_basis?: string | null }): string {
  return !item.price_basis && presentation === 'menu' && item.price_unit === 'per_head' && item.price_type !== 'on_request' ? ' per head' : ''
}

export function packagePrice(item: { price_type?: string | null; price_from?: Amount; price_to?: Amount; /** "per hour", or the supplier's own words. */ price_basis?: string | null }): string {
  const from = peso(item.price_from)
  const to = peso(item.price_to)
  if (item.price_type === 'on_request' || !from) return PRICE_ON_REQUEST
  const price = item.price_type === 'range' && to ? `${from} – ${to}` : item.price_type === 'fixed' ? from : `From ${from}`
  return item.price_basis ? `${price} ${item.price_basis}` : price
}
