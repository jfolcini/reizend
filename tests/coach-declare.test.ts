/** Naming the game, laying it open and putting two cards away are three decisions, and the review keeps them apart. */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import type { DeclareAdvice, GameEstimate } from '../src/ai/types.ts'
import { reviewDeclare } from '../src/coach/index.ts'
import {
  type Card,
  type Contract,
  contract,
  type GameState,
  GRAND,
  gameValue,
  NULL,
  parseCards,
  type Seat,
  type View,
  viewOf,
} from '../src/engine/index.ts'
import { cardsIn } from './helpers/coach.ts'
import { DECLARED, pairsOf, played } from './properties/arbitraries.ts'
import { forAll } from './properties/property.ts'

type Pair = [Card, Card]
const OPEN = { ouvert: true }

/** Twelve cards and a bid of 18: what a declarer sees after picking up. */
function twelve(hand: string): View {
  const cards = parseCards(hand)
  const rest = Array.from({ length: 32 }, (_, c) => c).filter((c) => !cards.includes(c))
  const g = {
    phase: 'declare',
    dealer: 0,
    hands: [rest.slice(0, 10), cards, rest.slice(10, 20)],
    skat: [],
    bid: 18,
    declarer: 1 as Seat,
  }
  return { ...viewOf(startOf(g), 1), hand: cards, bid: 18 }
}
function startOf(g: object): GameState {
  return {
    seed: 1,
    contract: null,
    trick: [],
    tricks: [],
    leader: 1,
    kontra: null,
    ramsch: null,
    result: null,
    dealt: { hands: [[], [], []], skat: [] },
    rules: { kontra: 'off', ramsch: 'off' },
    bidding: { stage: 'done', value: 18, turn: null, listener: 1, history: [] },
    ...g,
  } as unknown as GameState
}
const estimate = (v: View, c: Contract, discard: string, win: number): GameEstimate => {
  const { value } = gameValue(v.hand, c)
  return {
    contract: c,
    discard: parseCards(discard) as Pair,
    value,
    win,
    expected: value * (3 * win - 2),
  }
}
const sorted = (cs: readonly Card[]): string => cs.toSorted((a, b) => a - b).join()

describe('the review of a declaration', () => {
  // A learner put the right two cards away, named a hidden Null, and was told to put the same two cards away.
  const v = twelve('S7 S8 S10 H7 H8 H9 D7 D8 D10 C7 C9 C8')
  const away = parseCards('C9 H8') as Pair

  it('praises the right two cards when only "open" is missing', () => {
    const advice: DeclareAdvice = {
      options: [
        estimate(v, contract(NULL, OPEN), 'C9 H8', 0.99),
        estimate(v, contract(NULL), 'C9 H8', 0.99),
      ],
    }
    const r = reviewDeclare(v, { contract: contract(NULL), discard: away }, advice)
    expect(r.verdict).toBe('good')
    expect(r.text).toBe(
      'The right two cards. This hand cannot be caught, so play it open: 46 instead of 23.',
    )
    expect(r.broke).toBeUndefined()
  })

  it('gives both numbers when an open Null has a hole', () => {
    const weak = twelve('S7 S8 S10 H7 H8 H9 D8 C7 C9 CJ C8 HA')
    const advice: DeclareAdvice = {
      options: [
        estimate(weak, contract(NULL, OPEN), 'C8 HA', 0.81),
        estimate(weak, contract(NULL), 'C8 HA', 0.86),
      ],
    }
    const r = reviewDeclare(
      weak,
      { contract: contract(NULL), discard: parseCards('C8 HA') as Pair },
      advice,
    )
    expect(r.verdict).toBe('good')
    expect(r.text).toContain('it wins about 81% of the time, hidden 86%')
  })

  it('says what is wrong with open cards, and leaves the two cards alone', () => {
    const weak = twelve('S7 S8 S10 H7 H8 H9 D8 C7 C9 CJ C8 HA')
    const advice: DeclareAdvice = {
      options: [
        estimate(weak, contract(NULL), 'C8 HA', 0.9),
        estimate(weak, contract(NULL, OPEN), 'C8 HA', 0.55),
      ],
    }
    const r = reviewDeclare(
      weak,
      { contract: contract(NULL, OPEN), discard: parseCards('C8 HA') as Pair },
      advice,
    )
    expect(r.verdict).not.toBe('good')
    expect(r.text).toMatch(
      /^The right two cards\. But not with open cards\. The weak spot that stays is ♦8\./,
    )
    expect(r.text).not.toContain('Better: put')
  })

  it('compares two cards with the best two for the same announcement', () => {
    const advice: DeclareAdvice = {
      options: [
        estimate(v, contract(NULL, OPEN), 'C9 H8', 0.99),
        estimate(v, contract(NULL), 'S7 D7', 0.6),
      ],
    }
    const r = reviewDeclare(
      v,
      { contract: contract(NULL), discard: parseCards('S7 D7') as Pair },
      advice,
    )
    expect(['mistake', 'blunder', 'slip', 'good']).toContain(r.verdict)
    expect(cardsIn(/Better: put ([^.]*) away/.exec(r.text)?.[1] ?? '')).not.toEqual(
      parseCards('S7 D7'),
    )
  })

  it('knows that Schneider has to be made once it is announced', () => {
    const hand = twelve('CJ SJ CA C10 CK C9 HA H10 SA S10 D7 D8')
    const plain = contract(3, { hand: true })
    const bold = contract(3, { hand: true, schneiderAnnounced: true })
    const ten: View = { ...hand, hand: hand.hand.slice(0, 10) }
    const { value } = gameValue(ten.hand, plain)
    const advice: DeclareAdvice = {
      options: [{ contract: plain, discard: null, value, win: 0.8, expected: value * 0.4 }],
    }
    const r = reviewDeclare(ten, { contract: bold, discard: null }, advice)
    expect(['mistake', 'blunder']).toContain(r.verdict)
    expect(r.text).toContain('90 points instead of 61')
  })

  /** Any two cards for any game, and any order of merit the computer may have found. */
  forAll(
    'never recommends what was done',
    [
      played({ auction: 'alone', stop: 'end', jumps: false, sense: true }),
      fc.nat(),
      fc.nat(),
      fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 24, maxLength: 24 }),
    ],
    ({ states }, k, n, wins) => {
      const g = states.find((s) => s.phase === 'declare')
      fc.pre(g?.hands[g.declarer!].length === 12)
      const seen = viewOf(g, g.declarer!)
      const pairs = pairsOf(seen.hand)
      const contracts = [...DECLARED.map((x) => contract(x)), contract(NULL, OPEN)]
      const options = wins
        .map((win, i): GameEstimate => {
          const c = contracts[(k + i) % contracts.length]!
          const { value } = gameValue(seen.hand, c)
          return {
            contract: c,
            discard: pairs[(n + (i >> 2)) % pairs.length]!,
            value,
            win,
            expected: value * (3 * win - 2),
          }
        })
        .toSorted((a, b) => b.expected - a.expected)
      for (const c of contracts)
        for (const { discard } of options.slice(0, 6)) {
          const r = reviewDeclare(seen, { contract: c, discard }, { options })
          const put = /Better: put ([^.]*) away/.exec(r.text)?.[1]
          if (put) expect(sorted(cardsIn(put)), r.text).not.toBe(sorted(discard!))
          const game = /^(\w+).* was the better game/.exec(r.text)?.[1]
          if (game === 'Grand') expect(c.game, r.text).not.toBe(GRAND)
          if (game === 'Null') expect(c.game, r.text).not.toBe(NULL)
          if (r.text.includes('play it open')) expect(c.ouvert, r.text).toBe(false)
          if (r.text.includes('not with open cards')) expect(c.ouvert, r.text).toBe(true)
          if (r.text.includes('The right two cards'))
            expect(sorted(discard!)).toBe(sorted(options[0]!.discard!))
        }
    },
    { runs: 60 },
  )
})
