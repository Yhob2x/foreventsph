import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fieldMessage, installFieldMessages } from '@/lib/field-messages'

describe('messages under the fields (WP-9.41)', () => {
  let remove: () => void
  beforeEach(() => { remove = installFieldMessages() })
  afterEach(() => remove())

  function Form({ onSubmit }: { onSubmit: () => void }) {
    return (
      <form onSubmit={(event) => { event.preventDefault(); onSubmit() }}>
        <label>Name<input name="name" required data-missing="Enter your name." /></label>
        <label>Email<input name="email" type="email" aria-describedby="hint" /></label><p id="hint">We reply here.</p>
        <label><input type="checkbox" required />I agree</label>
        <button>Send</button>
      </form>
    )
  }

  it('says what is missing under each field, goes to the first, and keeps the form from being sent', async () => {
    const user = userEvent.setup()
    const sent = vi.fn()
    const bubble = vi.fn()
    render(<Form onSubmit={sent} />)
    const name = screen.getByLabelText('Name')
    name.addEventListener('invalid', (event) => bubble(event.defaultPrevented))
    await user.type(screen.getByLabelText('Email'), 'ana')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(sent).not.toHaveBeenCalled()
    expect(bubble).toHaveBeenCalledWith(true)
    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleName('Name')
    expect(name).toHaveAccessibleDescription('Enter your name.')
    expect(name).toBeInvalid()
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('We reply here. Enter an email address like name@example.com.')
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription('Tick this box to continue.')
  })

  it('asks for a complete time, not a date, when half of one is typed', () => {
    const field = Object.assign(document.createElement('input'), { type: 'time' })
    Object.defineProperty(field, 'validity', { value: { badInput: true } })
    expect(fieldMessage(field)).toBe('Enter a complete time, for example 2:30 PM.')
  })

  it('takes a message away once its field is changed, and leaves the page’s own description', async () => {
    const user = userEvent.setup()
    const sent = vi.fn()
    render(<Form onSubmit={sent} />)
    const email = screen.getByLabelText('Email')
    await user.type(email, 'ana')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await user.type(screen.getByLabelText('Name'), 'Ana')
    expect(screen.queryByText('Enter your name.')).not.toBeInTheDocument()
    await user.type(email, '@example.com')
    expect(email).toHaveAccessibleDescription('We reply here.')
    expect(email).toBeValid()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(sent).toHaveBeenCalledOnce()
    expect(document.querySelector('[data-field-message]')).toBeNull()
  })
})
