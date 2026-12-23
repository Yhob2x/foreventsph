import { cleanAmount, peso } from '@/lib/format/price'
import type { PromoContent } from '@/lib/supplier/promo-api'

export type Discount = { occasion: string; kind: 'percent' | 'peso'; amount: string; regular: string; until: string }

export const NO_DISCOUNT: Discount = { occasion: '', kind: 'percent', amount: '', regular: '', until: '' }

/** Starting ideas; the supplier may type any other occasion. */
export const OCCASIONS = ['Christmas promo', 'New Year promo', "Valentine's promo", 'Graduation promo', 'Summer promo', 'Fiesta promo', 'Wedding season promo', 'Halloween promo', 'Anniversary promo']

const AMOUNT = /^\d{1,9}(\.\d{1,2})?$/
const amountOf = (value: string) => {
  const clean = cleanAmount(value)
  return clean !== null && AMOUNT.test(clean) ? Number(clean) : null
}
const longDate = (day: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

/** Today in Manila as YYYY-MM-DD. */
export const manilaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date())

/** What is wrong with the discount, or null when it can be used. */
export function discountProblem(discount: Discount, today = manilaToday()): string | null {
  const amount = amountOf(discount.amount)
  const regular = amountOf(discount.regular)
  if (discount.kind === 'percent' && (amount === null || !Number.isInteger(amount) || amount < 1 || amount > 99)) return 'Enter a discount from 1 to 99 percent.'
  if (amount === null || amount <= 0) return 'Enter the pesos off, for example 500.'
  if (discount.regular.trim() && !regular) return 'Enter the regular price as an amount, for example 25,000.'
  if (regular && discount.kind === 'peso' && amount >= regular) return 'The discount must be lower than the regular price.'
  if (discount.until && discount.until < today) return 'Choose today or a later day as the last day.'
  return null
}

/**
 * The discount as design texts. Every text it owns is replaced, also with nothing, so no old price or date stays behind.
 * A layout without a price line shows both prices in the short line.
 */
export function discountTexts(discount: Discount, hasPrice: boolean): Pick<PromoContent, 'headline' | 'subline'> & Partial<Pick<PromoContent, 'price'>> {
  const amount = amountOf(discount.amount) ?? 0
  const regular = amountOf(discount.regular)
  const occasion = discount.occasion.trim()
  const off = discount.kind === 'percent' ? `${amount}% off` : `${peso(amount)} off`
  const centavos = regular && Math.round(regular * 100)
  const now = centavos && peso((discount.kind === 'percent' ? Math.round((centavos * (100 - amount)) / 100) : centavos - Math.round(amount * 100)) / 100)
  const until = discount.until && `Until ${longDate(discount.until)}`
  return {
    headline: occasion ? `${occasion}: ${off}` : off,
    subline: [now && !hasPrice && `Now ${now}, was ${peso(regular)}.`, until].filter(Boolean).join(' ') || null,
    ...(hasPrice && { price: now ? `${now} (was ${peso(regular)})` : null }),
  }
}
