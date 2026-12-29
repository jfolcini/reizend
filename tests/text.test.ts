/** The small helpers with words and numbers that every layer uses. */
import { describe, expect, it } from 'vitest'

import { cap, list, per100, signed } from '../src/engine/index.ts'

describe('words', () => {
  it('begin with a capital, also German ones, and nothing stays nothing', () => {
    expect([cap('grand'), cap('übung'), cap('♣ clubs'), cap('')]).toEqual([
      'Grand',
      'Übung',
      '♣ clubs',
      '',
    ])
  })
  it('stand in a row as one says them', () => {
    expect(list([])).toBe('')
    expect(list(['a'])).toBe('a')
    expect(list(['a', 'b'])).toBe('a and b')
    expect(list(['a', 'b', 'c'], 'or')).toBe('a, b or c')
  })
})

describe('numbers', () => {
  it('have a real minus sign, and nothing is neither plus nor minus', () => {
    expect([signed(24), signed(-48), signed(0), signed(-0.4), signed(0.6)]).toEqual([
      '+24',
      '−48',
      '0',
      '0',
      '+1',
    ])
  })
  it('count in hundreds', () => {
    expect([per100(0), per100(0.226), per100(1)]).toEqual([0, 23, 100])
  })
})
