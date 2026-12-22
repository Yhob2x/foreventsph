import { describe, expect, it } from 'vitest'
import { parseEnv } from '@/lib/env'

describe('parseEnv', () => {
  it('applies local defaults when nothing is configured', () => {
    expect(parseEnv({})).toEqual({
      VITE_APP_NAME: 'foreventsPh',
      VITE_GOOGLE_CLIENT_ID: '',
    })
  })

  it('enforces the exact brand casing', () => {
    expect(() => parseEnv({ VITE_APP_NAME: 'ForeventsPH' })).toThrow()
  })
})
