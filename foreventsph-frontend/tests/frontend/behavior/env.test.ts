import { describe, expect, it } from 'vitest'
import { parseEnv } from '@/lib/env'

describe('parseEnv', () => {
  it('applies local defaults when nothing is configured', () => {
    expect(parseEnv({})).toEqual({
      VITE_API_BASE_URL: 'http://localhost:8000/api/v1',
      VITE_API_ORIGIN: 'http://localhost:8000',
      VITE_APP_NAME: 'foreventsPh',
      VITE_GOOGLE_CLIENT_ID: '',
    })
  })

  it('rejects an invalid API URL', () => {
    expect(() => parseEnv({ VITE_API_BASE_URL: 'not a url' })).toThrow(/Invalid frontend environment/)
  })

  it('enforces the exact brand casing', () => {
    expect(() => parseEnv({ VITE_APP_NAME: 'ForeventsPH' })).toThrow()
  })
})
