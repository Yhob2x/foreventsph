import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '@/lib/auth/api'
import * as help from '@/lib/help'
import { COMMON_QUESTIONS, HELP_TOPICS, searchHelp } from '@/lib/help-topics'
import { renderRoute } from '../support/render-with-providers'

vi.mock('@/lib/auth/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/auth/api')>()), fetchMe: vi.fn() }))
vi.mock('@/lib/help', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/help')>()), getHelpChat: vi.fn() }))

const found = (text: string) => searchHelp(text).flatMap((topic) => topic.items.map((item) => item.id))

describe('Help page (WP-9.34)', () => {
  beforeEach(() => {
    vi.mocked(authApi.fetchMe).mockResolvedValue(null)
    vi.mocked(help.getHelpChat).mockResolvedValue({ started: false, messages: [] })
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterEach(() => { window.location.hash = '' })

  it('has one address per answer, and finds what people type', () => {
    const ids = HELP_TOPICS.flatMap((topic) => topic.items.map((item) => item.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(COMMON_QUESTIONS.every(Boolean)).toBe(true)
    expect(found('refund')).toContain('refund')
    expect(found('Verify')).toContain('get-verified')
    expect(found('photo upload')).toContain('upload-fails')
    expect(found('messenger')).toContain('messenger-did-not-open')
    expect(found('')).toEqual(ids)
    expect(found('xyzzy')).toEqual([])
  })

  it('searches, and offers a person when nothing is found', async () => {
    const user = userEvent.setup()
    renderRoute('/help')
    const search = screen.getByLabelText('Search the answers')
    await user.type(search, 'refund')
    expect(screen.getByText('Can I get a refund?')).toBeInTheDocument()
    expect(screen.queryByText('What is an album?')).not.toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'xyzzy')
    expect(screen.getByText(/No answer found/)).toBeInTheDocument()
    expect(await screen.findByLabelText('Your question')).toBeInTheDocument()
  })

  it('links to every topic and to the form, and hides the topics while searching', async () => {
    const user = userEvent.setup()
    renderRoute('/help')
    const links = within(screen.getByRole('navigation', { name: 'Help topics' })).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual(HELP_TOPICS.map((topic) => topic.title))
    for (const link of [...links, screen.getByRole('link', { name: 'Ask us' })]) {
      expect(document.getElementById(link.getAttribute('href')!.slice(1))).toBeInTheDocument()
    }
    await user.type(screen.getByLabelText('Search the answers'), 'refund')
    expect(screen.queryByRole('navigation', { name: 'Help topics' })).not.toBeInTheDocument()
  })

  it('opens the answer a link points to', () => {
    renderRoute('/help')
    expect(document.getElementById('pause')).not.toHaveAttribute('open')
    document.body.innerHTML = ''
    window.location.hash = '#pause'
    renderRoute('/help#pause')
    expect(document.getElementById('pause')).toHaveAttribute('open')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })
})
