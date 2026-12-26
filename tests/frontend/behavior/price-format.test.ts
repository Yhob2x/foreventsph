import { describe, expect, it } from 'vitest'
import { AMOUNT_PATTERN, cleanAmount, packagePrice, peso, servicePrice } from '@/lib/format/price'

describe('price wording', () => {
  it('drops empty centavos and keeps real ones', () => {
    expect(peso('50000.00')).toBe('₱50,000')
    expect(peso('1250.50')).toBe('₱1,250.50')
    expect(peso(null)).toBeNull()
  })

  it('accepts amounts the way people write them', () => {
    const accepts = (value: string) => new RegExp(`^(?:${AMOUNT_PATTERN})$`, 'v').test(value)
    expect(['25000', '25,000', '₱1,250.50', ' 350 '].every(accepts)).toBe(true)
    expect(['25,00', '1.234', 'about 500', '-5'].some(accepts)).toBe(false)
    expect(cleanAmount('₱25,000.50')).toBe('25000.50')
    expect(cleanAmount(' ')).toBeNull()
  })

  it('reads services the same everywhere', () => {
    expect(servicePrice({ price_from: '15000.00', price_to: '30000.00', price_unit: 'per_event' })).toBe('₱15,000 – ₱30,000 per event')
    expect(servicePrice({ price_from: '800.00', price_to: null, price_unit: 'per_head' })).toBe('From ₱800 per head')
    expect(servicePrice({ price_from: null })).toBe('Price on request')
    expect(servicePrice({ price_from: '1500.00', price_unit: 'per_set' })).toBe('From ₱1,500 per set')
    expect(servicePrice({ price_from: '500.00', price_to: '800.00', price_unit: 'per_trip' })).toBe('₱500 – ₱800 per trip')
  })

  it('labels packages by price type', () => {
    expect(packagePrice({ price_type: 'fixed', price_from: '50000.00' })).toBe('₱50,000')
    expect(packagePrice({ price_type: 'starting_at', price_from: '20000.00' })).toBe('From ₱20,000')
    expect(packagePrice({ price_type: 'range', price_from: '20000.00', price_to: '35000.00' })).toBe('₱20,000 – ₱35,000')
    expect(packagePrice({ price_type: 'on_request', price_from: null })).toBe('Price on request')
    expect(packagePrice({ price_type: 'starting_at', price_from: '450.00', price_basis: 'per head' })).toBe('From ₱450 per head')
    expect(packagePrice({ price_type: 'on_request', price_from: null, price_basis: 'per head' })).toBe('Price on request')
  })
})
