import type { SupplierPackage } from '@/lib/supplier/api'

export const createPackageFixture = (changes: Partial<SupplierPackage> = {}): SupplierPackage => ({
  id: '01jpackage000000000000000001', name: 'Gold', description: null, category: { slug: 'photography', name: 'Photography' }, service: null,
  full_event: null, album: null, missing: [], waiting_for: 0, price_type: 'on_request', price_from: null, price_to: null, price_unit: null, price_basis: null,
  min_guests: null, max_guests: null, inclusions: [], specs: null,
  details: { price_basis: null, exclusions: [], extra_charges: null, duration: null, turnaround: null, areas: null, terms: null },
  is_active: true, sort_order: 0, created_at: null, updated_at: null, ...changes,
})
