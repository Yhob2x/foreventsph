import type { Health } from '@/lib/system/health'

/** Health response fixture matching GET /api/v1/health. */
export const createHealth = (overrides: Partial<Health> = {}): Health => ({
  status: 'ok',
  service: 'foreventsPh API',
  version: 'v1',
  environment: 'local',
  time: '2026-12-19T08:00:00+00:00',
  checks: { database: 'ok' },
  ...overrides,
})
