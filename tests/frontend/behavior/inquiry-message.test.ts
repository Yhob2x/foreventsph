import { describe, expect, it } from 'vitest'
import { buildInquiryMessage } from '@/lib/public/inquiry-message'

describe('Messenger inquiry text', () => {
  it.each([
    ['Wedding', 'planning a wedding.'], ['Birthday', 'planning a birthday.'], ['Debut', 'planning a debut.'], ['Christening', 'planning a christening.'],
    ['Anniversary', 'planning an anniversary.'], ['Corporate', 'planning a corporate event.'], ['Other', 'planning an event.'], [undefined, 'planning an event.'],
  ])('names the event %s the way people say it', (eventType, expected) => {
    const base = { supplierName: 'Studio', reference: 'R', contactName: 'Jamie', eventType }
    expect(buildInquiryMessage(base)).toContain(expected)
    if (eventType === 'Other') expect(buildInquiryMessage({ ...base, interest: 'Buffet' })).toContain('offer for my event.')
  })

  it('reads as a polite, grouped message', () => {
    const text = buildInquiryMessage({
      supplierName: 'Sample Studio', reference: 'REF1', contactName: 'Jamie Customer', email: 'jamie@example.test',
      interest: 'Wedding photography', eventType: 'Wedding', eventDate: '2026-12-22', eventTime: '14:30', location: 'City of Kabankalan', guests: '500', budget: '50000',
    })
    expect(text).toBe([
      'Hi Sample Studio, good day!',
      '',
      'I found your business on foreventsPh and I am interested in your "Wedding photography" offer for my wedding. May I ask about your availability and rates?',
      '',
      'Event details',
      '• Event: Wedding',
      '• Date: Tuesday, December 22, 2026',
      '• Start time: 2:30 PM',
      '• Location: City of Kabankalan',
      '• Estimated guests: 500',
      '• Budget: ₱50,000',
      '',
      'Contact details',
      '• Name: Jamie Customer',
      '• Email: jamie@example.test',
      '',
      'Thank you, and I look forward to your reply.',
      'Jamie Customer',
      '',
      'Ref: REF1 (sent via foreventsPh)',
    ].join('\n'))
  })

  it('leaves out empty sections and adds notes when given', () => {
    const text = buildInquiryMessage({ supplierName: 'S', reference: 'R', contactName: 'J', message: 'Outdoor venue.' })
    expect(text).toContain('I am planning an event.')
    expect(text).not.toContain('Event details')
    expect(text).toContain('Notes\nOutdoor venue.')
  })
})
