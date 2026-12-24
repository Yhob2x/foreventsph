import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios'
import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { isTrustedVerifyUrl, logout, meQueryKey } from '@/lib/auth/api'
import { watchUser } from '@/lib/auth/session'
import { safeAdminRedirect, safeCustomerRedirect, safeSupplierRedirect } from '@/lib/auth/redirect'
import { isAdmin } from '@/lib/auth/roles'
import { createMe } from '../fixtures/me'

describe('safeSupplierRedirect', () => {
  it.each([
    ['/supplier/profile', '/supplier/profile'],
    [null, '/supplier/profile'],
    ['https://evil.example/supplier', '/supplier/profile'],
    ['//evil.example', '/supplier/profile'],
    ['/admin', '/supplier/profile'],
  ])('%s -> %s', (input, expected) => {
    expect(safeSupplierRedirect(input)).toBe(expected)
  })
})

describe('safeAdminRedirect', () => {
  it.each([
    ['/admin/taxonomy/locations', '/admin/taxonomy/locations'],
    ['/admin/login', '/admin'],
    ['/supplier', '/admin'],
    ['//evil.example/admin', '/admin'],
    [null, '/admin'],
  ])('%s -> %s', (input, expected) => {
    expect(safeAdminRedirect(input)).toBe(expected)
  })
})

describe('logout', () => {
  afterEach(() => vi.restoreAllMocks())
  const answer = (status: number) => new AxiosError('failed', undefined, undefined, null, { status, data: {}, headers: {}, statusText: '', config: { headers: new AxiosHeaders() } } as AxiosResponse)

  it('counts an ended session as signed out, and nothing else', async () => {
    const post = vi.spyOn(api, 'post')
    for (const status of [401, 419]) {
      post.mockRejectedValueOnce(answer(status))
      await expect(logout()).resolves.toBeUndefined()
    }
    post.mockRejectedValueOnce(answer(500))
    await expect(logout()).rejects.toMatchObject({ status: 500 })
    post.mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'))
    await expect(logout()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })
})

describe('watchUser', () => {
  it('forgets the previous user when another tab changed the session, and nothing on a plain refresh', () => {
    const client = new QueryClient()
    watchUser(client)
    client.setQueryData(meQueryKey, createMe())
    client.setQueryData(['private'], 'of A')
    client.setQueryData(meQueryKey, createMe({ name: 'New name' }))
    expect(client.getQueryData(['private'])).toBe('of A')
    client.setQueryData(meQueryKey, createMe({ id: '01jfakeuser000000000000002' }))
    expect(client.getQueryData(['private'])).toBeUndefined()
  })
})

describe('isAdmin', () => {
  it('accepts admin and super_admin only', () => {
    expect(isAdmin(createMe({ roles: ['admin'] }))).toBe(true)
    expect(isAdmin(createMe({ roles: ['super_admin'] }))).toBe(true)
    expect(isAdmin(createMe({ roles: ['supplier'] }))).toBe(false)
    expect(isAdmin(null)).toBe(false)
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

describe('safeCustomerRedirect', () => {
  it('allows public supplier profiles but not the supplier or admin areas', () => {
    expect(safeCustomerRedirect('/suppliers/bloom-studio?save=1')).toBe('/suppliers/bloom-studio?save=1')
    expect(safeCustomerRedirect('/supplier')).toBe('/')
    expect(safeCustomerRedirect('/supplier/profile')).toBe('/')
    expect(safeCustomerRedirect('/admin')).toBe('/')
    expect(safeCustomerRedirect('//evil.example')).toBe('/')
    expect(safeCustomerRedirect('/\t/evil.example')).toBe('/')
    expect(safeCustomerRedirect('/\n/evil.example')).toBe('/')
  })
})
