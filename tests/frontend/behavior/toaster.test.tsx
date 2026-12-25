import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Toaster } from '@/components/ui/toaster'
import { dismissToast, toast } from '@/lib/toast'

const region = () => document.querySelector('[aria-live="polite"]')

beforeEach(() => vi.useFakeTimers())
afterEach(() => { act(dismissToast); vi.useRealTimers() })

it('announces the newest message only, and takes it away after a while', () => {
  render(<Toaster />)
  expect(region()).toBeEmptyDOMElement() // the live region is there before the first message
  act(() => toast('Link copied'))
  act(() => toast('Saved'))
  expect(region()).toHaveTextContent('Saved')
  expect(screen.queryByText('Link copied')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(6000))
  expect(region()).toBeEmptyDOMElement()
})

it('waits while someone points at it, and the next message still goes away by itself', () => {
  render(<Toaster />)
  act(() => toast('Removed'))
  fireEvent.pointerEnter(screen.getByText('Removed').parentElement!)
  act(() => vi.advanceTimersByTime(20_000))
  expect(screen.getByText('Removed')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Close message' }))
  act(() => toast('Second'))
  act(() => vi.advanceTimersByTime(6000))
  expect(screen.queryByText('Second')).not.toBeInTheDocument()
})

it('runs its action once and closes', () => {
  const undo = vi.fn()
  render(<Toaster />)
  act(() => toast('Removed', { action: { label: 'Undo', onClick: undo } }))
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(undo).toHaveBeenCalledOnce()
  expect(screen.queryByText('Removed')).not.toBeInTheDocument()
})
