import * as fc from 'fast-check'
import { describe, expect } from 'vitest'

import {
  type Card,
  cardCode,
  cardsCode,
  cardText,
  DECK,
  fromMask,
  isDud,
  isFull,
  JACK_MASK,
  parseCard,
  parseCards,
  pointsOf,
  popcount,
  SUIT_MASK,
  SUITS,
  suitOf,
  sumPoints,
  toMask,
} from '../../src/engine/index.ts'
import { cards, complaint } from './arbitraries.ts'
import { forAll, forEvery } from './property.ts'

const ascending = (cs: readonly Card[]): Card[] => [...cs].toSorted((a, b) => a - b)

describe('a card', () => {
  forEvery(
    'is the same after it has been written down and read, in letters and in symbols',
    DECK,
    (c) => {
      expect(parseCard(cardCode(c))).toBe(c)
      expect(parseCard(cardText(c))).toBe(c)
    },
  )

  forEvery('is a full, a dud, or worth two to four points', DECK, (c) => {
    expect(isFull(c)).toBe(pointsOf(c) >= 10)
    expect(isDud(c)).toBe(pointsOf(c) === 0)
    if (!isFull(c) && !isDud(c)) expect([2, 3, 4]).toContain(pointsOf(c))
  })

  forAll(
    'is one of the thirty-two or an error, whatever text is read',
    [fc.oneof(fc.string(), fc.stringMatching(/^[DHSC♦♥♠♣ ][\dQKTAJ]{0,3}$/))],
    (text) => {
      const c = { read: Number.NaN }
      const error = complaint(() => {
        c.read = parseCard(text)
      })
      if (error === null) expect(DECK).toContain(c.read)
      else expect(error).toBe(`Not a card: "${text}"`)
    },
    {
      runs: 500,
      examples: [[''], ['D'], ['7'], ['DT'], ['D10'], ['Dconstructor'], ['♦️7'], ['constructor']],
    },
  )
})

describe('a list of cards', () => {
  forAll(
    'is the same, and in the same order, after it has been written down and read',
    [cards()],
    (cs) => {
      expect(parseCards(cardsCode(cs))).toEqual(cs)
    },
  )

  const separator = fc.stringMatching(/^[ ,|\n\t]{1,3}$/)
  forAll('may be separated by blanks, commas and lines', [cards(), separator], (cs, between) => {
    expect(parseCards(`${between}${cs.map((c) => cardText(c)).join(between)}${between}`)).toEqual(
      cs,
    )
  })

  forAll('is refused if a card is in it twice', [cards(1, 12), fc.nat()], (cs, n) => {
    const twice = [...cs, cs[n % cs.length]!]
    expect(complaint(() => parseCards(cardsCode(twice)))).toMatch(/^Duplicate card/)
  })

  forAll('and the cards that are not in it are worth 120 points together', [cards()], (cs) => {
    expect(sumPoints(cs) + sumPoints(DECK.filter((c) => !cs.includes(c)))).toBe(120)
  })
})

describe('a bit mask', () => {
  forAll('holds exactly the cards that were put into it', [cards()], (cs) => {
    expect(fromMask(toMask(cs))).toEqual(ascending(cs))
    expect(popcount(toMask(cs))).toBe(cs.length)
  })

  forAll('joins, cuts and compares sets of cards', [cards(), cards()], (a, b) => {
    const [x, y] = [toMask(a), toMask(b)]
    expect(fromMask(x | y)).toEqual(DECK.filter((c) => a.includes(c) || b.includes(c)))
    expect(fromMask(x & y)).toEqual(DECK.filter((c) => a.includes(c) && b.includes(c)))
    expect(fromMask(x & ~y)).toEqual(DECK.filter((c) => a.includes(c) && !b.includes(c)))
  })

  forAll('has as many bits as a slow count finds', [fc.integer()], (m) => {
    expect(popcount(m)).toBe([...(m >>> 0).toString(2)].filter((bit) => bit === '1').length)
  })

  forEvery('of a suit covers its eight cards', SUITS, (s) => {
    expect(fromMask(SUIT_MASK[s]!)).toEqual(DECK.filter((c) => suitOf(c) === s))
    expect(popcount(SUIT_MASK[s]! & JACK_MASK)).toBe(1)
  })
})
