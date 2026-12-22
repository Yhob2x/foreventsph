import { describe, expect, it } from 'vitest'
import { compactCount } from '@/lib/format/count'

describe('compactCount', () => {
  it('keeps small numbers and shortens large ones', () => {
    expect(compactCount(403)).toBe('403')
    expect(compactCount(1250)).toBe('1.3K')
    expect(compactCount(395600)).toBe('395.6K')
    expect(compactCount(4100000)).toBe('4.1M')
  })
})
