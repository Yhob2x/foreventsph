import type { Me } from '@/lib/auth/api'

/** Synthetic test identity only — not real supplier data. */
export function createMe(overrides: Partial<Me> = {}): Me {
  return {
    id: '01jfake0000000000000000000',
    name: 'Test Owner',
    email: 'owner@example.test',
    email_verified: false,
    mobile_number: null,
    interests: [],
    roles: ['supplier'],
    two_factor_enabled: false,
    two_factor_setup_required: false,
    suppliers: [{ id: '01jfake0000000000000000001', name: 'Test Supplier', slug: 'test-supplier', status: 'draft', role: 'owner' }],
    ...overrides,
  }
}
