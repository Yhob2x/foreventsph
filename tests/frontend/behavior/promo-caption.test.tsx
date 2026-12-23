import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PromoCaption } from '@/components/supplier/promo/promo-caption'
import { ShapePicker } from '@/components/supplier/promo/promo-preview'
import { buildCaption, RATIO_LABEL } from '@/lib/supplier/promo-api'

/** Synthetic data for these tests only. */
const source = {
  headline: 'Garden weddings', subline: ' Packages for June ', price: '₱25,000', name: 'Sulyap Studio',
  category: 'Hair & Makeup', town: 'Kabankalan City', url: 'https://example.test/share/suppliers/sulyap',
}

describe('Promo caption', () => {
  it('is built from the design texts and the real profile, with town and category hashtags', () => {
    expect(buildCaption(source)).toBe([
      'Garden weddings\nPackages for June\n₱25,000',
      'Sulyap Studio · Hair & Makeup in Kabankalan City\nSee our work and send us an inquiry on foreventsPh: https://example.test/share/suppliers/sulyap',
      '#KabankalanEvents #KabankalanHairMakeup #NegrosEvents',
    ].join('\n\n'))
  })

  it('leaves out what is missing and never invents a link or claim', () => {
    const caption = buildCaption({ ...source, subline: null, price: '', town: null, url: null })
    expect(caption).toBe('Garden weddings\n\nSulyap Studio · Hair & Makeup\n\n#NegrosHairMakeup #NegrosEvents')
    expect(caption).not.toMatch(/best|#1|review|book/i)
  })

  it('can be edited, copied and started over', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    render(<PromoCaption built="Hello from us" />)

    const box = screen.getByLabelText('Caption')
    expect(box).toHaveValue('Hello from us')
    await user.type(box, '!')
    await user.click(screen.getByRole('button', { name: 'Copy caption' }))
    expect(writeText).toHaveBeenCalledWith('Hello from us!')
    expect(await screen.findByText('Caption copied.')).toBeInTheDocument()

    writeText.mockRejectedValueOnce(new Error('denied'))
    await user.click(screen.getByRole('button', { name: 'Copy caption' }))
    expect(await screen.findByText(/Copy did not work here/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Start over' }))
    expect(box).toHaveValue('Hello from us')
  })
})

describe('Story shape', () => {
  it('is offered with its size next to the other shapes', async () => {
    const onChange = vi.fn()
    const ratios = [{ key: 'square', width: 1080, height: 1080 }, { key: 'story', width: 1080, height: 1920 }] as const
    render(<ShapePicker ratios={[...ratios]} value={ratios[0]} onChange={onChange} />)
    expect(RATIO_LABEL.story).toBe('Story')
    expect(screen.getByText('1080 × 1920')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('radio', { name: /Story/ }))
    expect(onChange).toHaveBeenCalledWith(ratios[1])
  })
})
