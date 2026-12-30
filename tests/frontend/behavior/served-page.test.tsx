import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/hooks/use-market', () => ({ useMarket: () => 'Negros' }))

const describedAs = () => document.head.querySelector<HTMLMetaElement>('meta[name="description"]')?.content

/** WP-9.33: the server's fuller title and description stay on the page the visitor opened. */
describe('title and description of the opened page', () => {
  const open = async (title: string) => {
    document.title = title
    document.head.innerHTML += '<meta name="description" content="Flowers for weddings in Kabankalan.">'
    window.history.replaceState(null, '', '/suppliers/bloom')
    vi.resetModules()
    return (await import('@/hooks/use-public-seo')).usePublicSeo
  }
  beforeEach(() => { document.head.innerHTML = '' })
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('keeps them there, writes its own elsewhere, and restores them on the way back', async () => {
    const usePublicSeo = await open('Bloom | Event supplier in Kabankalan | foreventsPh')
    const view = renderHook(({ title }) => usePublicSeo(title, 'Short.'), { initialProps: { title: 'Bloom' } })
    expect(document.title).toBe('Bloom | Event supplier in Kabankalan | foreventsPh')
    expect(describedAs()).toBe('Flowers for weddings in Kabankalan.')
    window.history.replaceState(null, '', '/suppliers/other')
    view.rerender({ title: 'Other' })
    expect(document.title).toBe('Other | foreventsPh')
    expect(describedAs()).toBe('Short.')
    window.history.replaceState(null, '', '/suppliers/bloom')
    view.rerender({ title: 'Bloom' })
    expect(document.title).toBe('Bloom | Event supplier in Kabankalan | foreventsPh')
  })

  it('writes its own when the server gave only the general title', async () => {
    const usePublicSeo = await open('foreventsPh | Event suppliers in Negros')
    renderHook(() => usePublicSeo('Bloom', 'Short.'))
    expect(document.title).toBe('Bloom | foreventsPh')
  })
})
