import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { SupplierInquiryDialog } from '@/components/public/on-demand'
import { supplierSchema } from '@/lib/public/discovery'

vi.mock('@/components/public/supplier-inquiry-dialog', () => new Promise(() => {})) // a download that never ends

const supplier = supplierSchema.parse({ slug: 'bloom-studio', name: 'Bloom Studio' })

it('Escape or Back cancels a layer that is still downloading, before the page reacts to the key', () => {
  const onClose = vi.fn()
  const page = vi.fn()
  render(<div onKeyDown={page}><button>Page</button><SupplierInquiryDialog supplier={supplier} onClose={onClose} /></div>)
  expect(screen.getByRole('status')).toHaveTextContent('Opening…')
  fireEvent.keyDown(screen.getByRole('button', { name: 'Page' }), { key: 'Escape' })
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(page).not.toHaveBeenCalled()
  window.dispatchEvent(new PopStateEvent('popstate'))
  expect(onClose).toHaveBeenCalledTimes(2)
})
