import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import {
  BASE_VALUE,
  BIDS,
  type Card,
  type Contract,
  contract,
  DECK,
  type FinalTally,
  floorBid,
  type Game,
  gameValue,
  germanNumber,
  matadors,
  NULL,
  nextBid,
  type Outcome,
  reasonOf,
  settle,
  spokenBid,
  tournamentScores,
  trumpOrder,
} from '../../src/engine/index.ts'
import { anyGame, cards, contracts, seats, TRUMP_GAMES } from './arbitraries.ts'
import { forAll, forEvery } from './property.ts'

const twelve = (): fc.Arbitrary<Card[]> => cards(12, 12)
const trumpGame = (): fc.Arbitrary<Game> => anyGame(TRUMP_GAMES)
/** Schwarz is Schneider as well. */
const outcomes = (): fc.Arbitrary<Outcome> =>
  fc.constantFrom({}, { schneider: true }, { schneider: true, schwarz: true })

describe('matadors', () => {
  forAll(
    'are the top trumps in a row that are all held or all missing',
    [twelve(), trumpGame()],
    (cs, game) => {
      const m = matadors(cs, game)
      const held = trumpOrder(game).map((c) => cs.includes(c))
      expect(m.with).toBe(held[0])
      expect(held.slice(0, m.count).every((h) => h === m.with)).toBe(true)
      expect(held[m.count]).not.toBe(m.with)
    },
  )

  forAll(
    'are as many for the defenders, the other way round',
    [cards(), trumpGame()],
    (cs, game) => {
      const m = matadors(cs, game)
      const others = DECK.filter((c) => !cs.includes(c))
      expect(matadors(others, game)).toEqual({ with: !m.with, count: m.count })
    },
  )
})

describe('the value of a game', () => {
  forAll('is a number that can be bid', [twelve(), contracts(), outcomes()], (cs, c, outcome) => {
    expect(BIDS).toContain(gameValue(cs, c, outcome).value)
  })

  forAll(
    'grows by the base value with every step of the chant',
    [twelve(), contracts(TRUMP_GAMES), outcomes()],
    (cs, c, o) => {
      const v = gameValue(cs, c, o)
      expect(v.base).toBe(BASE_VALUE[c.game])
      expect(v.steps[0]!.total).toBe(matadors(cs, c.game).count)
      v.steps.slice(1).forEach((s, i) => {
        expect(s.total).toBe(v.steps[i]!.total + 1)
      })
      expect(v.multiplier).toBe(v.steps.at(-1)!.total)
      expect(v.value).toBe(v.base * v.multiplier)
      expect(v.spoken.split(', ')).toHaveLength(v.steps.length + 1)
      expect(v.spoken).toMatch(new RegExp(` ${v.base}: ${v.value}$`))
    },
  )

  const flags = fc.record(
    {
      hand: fc.boolean(),
      schneiderAnnounced: fc.boolean(),
      schwarzAnnounced: fc.boolean(),
      ouvert: fc.boolean(),
    },
    { noNullPrototype: true },
  )
  forAll(
    'never drops because somebody promises more or takes more',
    [twelve(), trumpGame(), flags, flags, outcomes(), outcomes()],
    (cs, game, less, more, o, p) => {
      const both = Object.fromEntries(
        Object.entries(less).map(([k, on]) => [k, on || more[k as keyof typeof more]]),
      )
      const small = gameValue(cs, contract(game, less), o).value
      expect(gameValue(cs, contract(game, both), { ...o, ...p }).value).toBeGreaterThanOrEqual(
        small,
      )
    },
  )

  forAll(
    'is fixed in Null, whatever the cards and the result',
    [twelve(), contracts([NULL]), outcomes()],
    (cs, c, o) => {
      expect(gameValue(cs, c, o).value).toBe(
        { '': 23, h: 35, o: 46, ho: 59 }[`${c.hand ? 'h' : ''}${c.ouvert ? 'o' : ''}`],
      )
    },
  )
})

describe('the ladder of bids', () => {
  it('has every value that a game can have, and no other', () => {
    const values = new Set<number>()
    const all = [
      {},
      { hand: true },
      { schneiderAnnounced: true },
      { schwarzAnnounced: true },
      { ouvert: true },
    ]
    for (const game of TRUMP_GAMES)
      for (let n = 1; n <= trumpOrder(game).length; n++)
        for (const extra of all)
          for (const o of [{}, { schneider: true }, { schwarz: true }])
            values.add(gameValue(trumpOrder(game).slice(0, n), contract(game, extra), o).value)
    for (const hand of [false, true])
      for (const ouvert of [false, true])
        values.add(gameValue([], contract(NULL, { hand, ouvert })).value)
    expect([...values].toSorted((a, b) => a - b)).toEqual(BIDS)
  })

  forAll(
    'has nothing between a number and the next bid above or below it',
    [fc.integer({ min: -3, max: 300 })],
    (n) => {
      const [below, above] = [floorBid(n), nextBid(n)]
      expect(below === 0 || BIDS.includes(below)).toBe(true)
      expect(below).toBeLessThanOrEqual(Math.max(0, n))
      if (above !== null) expect(above).toBeGreaterThan(n)
      expect(BIDS.filter((b) => b > below && b < (above ?? Number.POSITIVE_INFINITY))).toEqual([])
    },
  )

  forEvery(
    'is said in German with a part of the full number, except for zwo and null',
    BIDS,
    (b) => {
      if (b === 22) return spokenBid(b) === 'zwo'
      if (b === 23) return spokenBid(b) === 'null'
      return germanNumber(b).includes(spokenBid(b))
    },
  )
})

describe('German numbers', () => {
  const upTo = Array.from({ length: 299 }, (_, i) => i + 1)

  it('are different words for different numbers', () => {
    expect(new Set(upTo.map(germanNumber)).size).toBe(upTo.length)
  })

  forEvery('put the ones before the tens and the hundreds in front', upTo, (n) => {
    const word = germanNumber(n)
    const [ones, tens] = [n % 10, n % 100]
    const one = ones === 1 ? 'ein' : germanNumber(ones)
    if (n > 100 && tens > 0) expect(word).toBe(germanNumber(n - tens) + germanNumber(tens))
    else if (n > 20 && n < 100 && ones > 0) expect(word).toBe(`${one}und${germanNumber(n - ones)}`)
    else if (n > 12 && n < 20)
      expect(word).toBe(`${one.slice(0, ones === 6 || ones === 7 ? 4 : undefined)}zehn`)
    else if (n % 100 === 0) expect(word).toMatch(/^(ein|zwei)hundert$/)
    else if (n >= 20) expect(word).toMatch(/(zig|ßig)$/)
  })
})

/** A game that has been played: what the declarer held, named and bid, and what came of it. */
interface Finished {
  held: Card[]
  c: Contract
  bid: number
  tally: FinalTally
}
const finished = (all?: readonly Game[]): fc.Arbitrary<Finished> =>
  fc
    .tuple(
      twelve(),
      contracts(all),
      fc.constantFrom(...BIDS),
      fc.nat({ max: 10 }),
      fc.nat({ max: 120 }),
    )
    .map(([held, c, bid, tricks, points]) => ({
      held,
      c,
      bid,
      tally: {
        // All tricks bring all points. Without a trick there is only the skat.
        declarerPoints: tricks === 10 ? 120 : tricks === 0 ? points % 23 : points,
        declarerTricks: tricks,
        defenderTricks: 10 - tricks,
      },
    }))
const factors = fc.constantFrom(1, 2, 4)
/** The same deal with the sides exchanged. */
const mirrored = (t: FinalTally): FinalTally => ({
  declarerPoints: 120 - t.declarerPoints,
  declarerTricks: t.defenderTricks,
  defenderTricks: t.declarerTricks,
})

describe('a finished game', () => {
  forAll('shares 120 points between the two sides', [finished()], ({ held, c, bid, tally }) => {
    const r = settle(held, c, bid, tally)
    expect(r.declarerPoints).toBe(tally.declarerPoints)
    expect(r.declarerPoints + r.defenderPoints).toBe(120)
  })

  forAll(
    'with trumps is won with 61 points, if the promises are kept and the bid is covered',
    [finished(TRUMP_GAMES)],
    ({ held, c, bid, tally }) => {
      const p = tally.declarerPoints
      const schwarz = tally.declarerTricks === 0 || tally.defenderTricks === 0
      const worth = gameValue(held, c, { schneider: schwarz || p <= 30 || p >= 90, schwarz }).value
      const kept =
        (!c.schneiderAnnounced || p >= 90) && (!c.schwarzAnnounced || tally.defenderTricks === 0)
      expect(settle(held, c, bid, tally).won).toBe(p >= 61 && kept && worth >= bid)
    },
    { runs: 400 },
  )

  forAll('of Null is won without a single trick', [finished([NULL])], ({ held, c, bid, tally }) => {
    expect(settle(held, c, bid, tally).won).toBe(tally.declarerTricks === 0)
  })

  forAll(
    'brings its value, or costs twice that, as often as it was doubled',
    [finished(), factors],
    (x, factor) => {
      const r = settle(x.held, x.c, x.bid, x.tally, factor)
      expect(r.score).toBe(factor * (r.won ? r.value.value : -2 * r.value.value))
      expect(r).toEqual({ ...settle(x.held, x.c, x.bid, x.tally), factor, score: r.score })
    },
  )

  forAll('is worth the same for either side, won or lost', [finished()], ({ held, c, tally }) => {
    const [one, other] = [settle(held, c, 18, tally), settle(held, c, 18, mirrored(tally))]
    expect(one.value).toEqual(other.value)
    expect([one.schneider, one.schwarz]).toEqual([other.schneider, other.schwarz])
    if (c.game !== NULL) expect(one.won && other.won).toBe(false)
  })

  forAll(
    'that was overbid costs the smallest multiple of its base value that covers the bid',
    [finished(TRUMP_GAMES)],
    ({ held, c, bid, tally }) => {
      const r = settle(held, c, bid, tally)
      const base = BASE_VALUE[c.game]!
      fc.pre(r.overbid)
      expect(r.won).toBe(false)
      expect(r.value.value % base).toBe(0)
      expect(r.value.value).toBeGreaterThanOrEqual(bid)
      expect(r.value.value - base).toBeLessThan(bid)
    },
    { runs: 200 },
  )

  forAll('says in one sentence what decided it', [finished()], ({ held, c, bid, tally }) => {
    const r = settle(held, c, bid, tally)
    expect(r.reason).toMatch(/^[A-Z].*\.$/)
    expect(r.reason.startsWith('Overbid')).toBe(r.overbid)
    if (!r.won && c.game !== NULL && tally.declarerPoints === 60 && !r.overbid)
      expect(r.reason).toMatch(/^Sixty each/)
    // To the declarer in person the same thing is said with the same numbers, and never as if somebody else had played.
    const you = reasonOf(r, c, bid, 'You')
    expect(you).toMatch(/^[A-Z].*\.$/)
    expect(you).not.toMatch(/declarer/)
    expect(you.match(/\d+/g)).toEqual(r.reason.match(/\d+/g))
  })

  forAll(
    'goes on a tournament sheet with 50 for the declarer or a share for the others, and never doubled',
    [finished(), seats(), fc.constantFrom<3 | 4>(3, 4), factors],
    ({ held, c, bid, tally }, declarer, players, factor) => {
      const plain = settle(held, c, bid, tally)
      const sheet = tournamentScores(declarer, players, settle(held, c, bid, tally, factor))
      expect(sheet).toHaveLength(players)
      sheet.forEach((n, seat) => {
        if (seat === declarer) expect(n).toBe(plain.score + (plain.won ? 50 : -50))
        else expect(n).toBe(plain.won ? 0 : players === 3 ? 40 : 30)
      })
    },
  )
})
