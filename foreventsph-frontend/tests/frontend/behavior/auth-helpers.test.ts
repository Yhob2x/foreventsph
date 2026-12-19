import { describe, expect, it } from 'vitest'
import { isTrustedVerifyUrl } from '@/lib/auth/api'
import { safeSupplierRedirect } from '@/lib/auth/redirect'

describe('safeSupplierRedirect', () => {
  it.each([
    ['/supplier/profile', '/supplier/profile'],
    [null, '/supplier'],
    ['https://evil.example/supplier', '/supplier'],
    ['//evil.example', '/supplier'],
    ['/admin', '/supplier'],
  ])('%s -> %s', (input, expected) => {
    expect(safeSupplierRedirect(input)).toBe(expected)
  })
})

describe('isTrustedVerifyUrl', () => {
  it('accepts only the API verification endpoint', () => {
    expect(isTrustedVerifyUrl('http://localhost:8000/api/v1/auth/email/verify/a/b?signature=x')).toBe(true)
    expect(isTrustedVerifyUrl('http://localhost:8000.evil.example/api/v1/auth/email/verify/a/b')).toBe(false)
    expect(isTrustedVerifyUrl('http://localhost:8000/api/v1/auth/email/verify/../../me')).toBe(false)
    expect(isTrustedVerifyUrl(null)).toBe(false)
  })
})
