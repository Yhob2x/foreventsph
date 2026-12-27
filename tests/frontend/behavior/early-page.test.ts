import { router } from '@inertiajs/react'
import { QueryClient } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import { loadSupplierEarly } from '@/lib/early-page'
import { getSupplier } from '@/lib/public/discovery'

vi.mock('@/pages/public/supplier', () => ({ default: () => null }))
vi.mock('@/lib/public/discovery', async (original) => ({ ...await original<object>(), getSupplier: vi.fn(async () => ({})) }))

afterEach(() => vi.restoreAllMocks())

it('asks for a supplier as soon as its link is pressed, and for nothing on other visits', () => {
  const on = vi.spyOn(router, 'on')
  loadSupplierEarly(new QueryClient())
  expect(on.mock.calls[0][0]).toBe('start')
  const start = (path: string, visit = {}) => on.mock.calls[0][1]({ detail: { visit: { url: new URL(path, window.location.origin), method: 'get', prefetch: false, ...visit } } } as never)

  start('/categories/catering')
  start('/suppliers/lens-co/other')
  start('/suppliers/lens-co', { method: 'post' })
  expect(getSupplier).not.toHaveBeenCalled()

  start('/suppliers/lens-co?ref=x#photo-1')
  expect(getSupplier).toHaveBeenCalledExactlyOnceWith('lens-co')
})
