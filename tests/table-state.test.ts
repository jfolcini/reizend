/** The small questions that the table asks itself (src/app/play/state.ts). */
import { describe, expect, it } from 'vitest'

import {
  type Advice,
  actionCode,
  adviceAction,
  callsOf,
  type Deal,
  goalOf,
  owesAnswer,
  passedOut,
  priceOfGivingUp,
  replayLog,
  restarted,
  type SheetRow,
  sheetRow,
  skipping,
  type TableState,
  turned,
  whoMayDouble,
} from '../src/app/play/state.ts'
import {
  type Action,
  apply,
  type Contract,
  contract,
  type Dealt,
  type GameState,
  GRAND,
  type HouseRules,
  legalActions,
  NULL,
  newGame,
  type Pair,
  parseCard,
  parseCards,
  RAMSCH,
} from '../src/engine/index.ts'

const pair = (text: string): Pair => {
  const [a, b] = parseCards(text)
  return [a!, b!]
}
const pass: Action = { type: 'pass' }
const bid = (value: number): Action => ({ type: 'bid', value })
const PUB: HouseRules = { kontra: 'anyone', ramsch: 'plain' }
/** The learner is forehand: 1 speaks first, then 2. */
const fresh = newGame(1, 2, undefined, PUB)

describe('the short text for what somebody has done', () => {
  const everything = { hand: true, schneiderAnnounced: true, schwarzAnnounced: true, ouvert: true }
  it.each<[string, Action]>([
    ['b18', bid(18)],
    ['hold', { type: 'hold' }],
    ['CJ', { type: 'play', card: parseCard('CJ') }],
    ['k2', { type: 'kontra', seat: 2 }],
    ['re', { type: 're' }],
    ['p:D7 C9', { type: 'push', cards: pair('C9 D7') }],
    ['d4:D7 C9', { type: 'declare', contract: contract(GRAND), discard: pair('C9 D7') }],
    ['d4h:', { type: 'declare', contract: contract(GRAND, { hand: true }) }],
    ['d4hszo:', { type: 'declare', contract: contract(GRAND, everything) }],
  ])('is %s', (code, action) => {
    expect(actionCode(action)).toBe(code)
  })

  it('does not care which of two cards was put away first', () => {
    const put = (cards: Pair): Action => ({
      type: 'declare',
      contract: contract(GRAND),
      discard: cards,
    })
    expect(actionCode(put(pair('C9 D7')))).toBe(actionCode(put(pair('D7 C9'))))
  })
})

describe('what the coach would do', () => {
  const listening = replayLog(fresh, [bid(20)])
  const estimate = {
    contract: contract(GRAND),
    discard: pair('D7 D8'),
    value: 48,
    win: 0.9,
    expected: 40,
  }
  const doubling = { declarerWins: 0.4, even: 0.67, samples: 0 }
  const alone = replayLog(fresh, [
    pass,
    pass,
    bid(18),
    { type: 'declare', contract: contract(GRAND, { hand: true }) },
  ])
  const against = replayLog(fresh, [
    bid(18),
    pass,
    pass,
    { type: 'declare', contract: contract(GRAND, { hand: true }) },
  ])

  it.each<[string, Advice, Action | null]>([
    ['says yes up to the limit', { kind: 'bid', data: { limit: 20, games: [] } }, { type: 'hold' }],
    ['passes above it', { kind: 'bid', data: { limit: 18, games: [] } }, pass],
    [
      'picks up the skat',
      { kind: 'skat', data: { pickup: true, hand: estimate, pickupExpected: 20 } },
      { type: 'pickup' },
    ],
    [
      'plays from the hand if that is better',
      { kind: 'skat', data: { pickup: false, hand: estimate, pickupExpected: 20 } },
      { type: 'declare', contract: contract(GRAND) },
    ],
    [
      'picks up the skat if no game from the hand is good enough',
      { kind: 'skat', data: { pickup: false, hand: null, pickupExpected: 20 } },
      { type: 'pickup' },
    ],
    [
      'names the best game and puts two cards away',
      { kind: 'declare', data: { options: [estimate] } },
      { type: 'declare', contract: contract(GRAND), discard: pair('D7 D8') },
    ],
    [
      'names nothing without two cards to put away',
      { kind: 'declare', data: { options: [{ ...estimate, discard: null }] } },
      null,
    ],
    [
      'plays the best card',
      {
        kind: 'play',
        data: { samples: 0, options: [{ card: parseCard('CA'), win: 1, points: 80, score: 1 }] },
      },
      { type: 'play', card: parseCard('CA') },
    ],
    [
      'has nothing to say without a card',
      { kind: 'play', data: { samples: 0, options: [] } },
      null,
    ],
    [
      'looks at the skat before a Ramsch',
      { kind: 'push', data: { look: true, options: [] } },
      { type: 'pickup' },
    ],
    [
      'or hands it on unseen',
      { kind: 'push', data: { look: false, options: [] } },
      { type: 'shove' },
    ],
    [
      'hands on the two cards that are best gone',
      {
        kind: 'push',
        data: { look: true, options: [{ cards: pair('CA SA'), win: 1, expected: 0 }] },
      },
      { type: 'push', cards: pair('CA SA') },
    ],
    [
      'keeps quiet if doubling does not pay',
      { kind: 'kontra', data: { ...doubling, say: false } },
      null,
    ],
  ])('%s', (_, advice, action) => {
    expect(adviceAction(listening, advice)).toEqual(action)
  })

  it('is Re for a declarer and Kontra for a defender', () => {
    const say: Advice = { kind: 'kontra', data: { ...doubling, say: true } }
    expect(adviceAction(alone, say)).toEqual({ type: 're' })
    expect(adviceAction(against, say)).toEqual({ type: 'kontra', seat: 0 })
  })
})

describe('what stands in the bubbles during the auction', () => {
  const calls = (...log: Action[]) => {
    let n = 0
    return callsOf(replayLog(fresh, log), () => ++n).map((b) => b?.call?.de ?? null)
  }

  it('is the last word of everybody, each in their own way', () => {
    expect(calls()).toEqual([null, null, null])
    expect(calls(bid(18))).toEqual([null, 'Achtzehn', null])
    expect(calls(bid(18), { type: 'hold' }, bid(22))).toEqual(['Ja', 'Zwo', null])
    expect(calls(bid(18), { type: 'hold' }, pass, pass)).toEqual(['Ja', 'Passe', 'Weg'])
    expect(calls(bid(18), pass)).toEqual(['Weg', 'Achtzehn', null])
  })

  it('has the English beside it, and the number for whoever wants to hear it', () => {
    const said = callsOf(replayLog(fresh, [bid(18), { type: 'hold' }, pass]), () => 1).map(
      (b) => b?.call,
    )
    expect(said).toEqual([
      { de: 'Ja', en: 'yes to 18', value: 18 },
      { de: 'Passe', en: 'pass' },
      undefined,
    ])
    const [, first] = callsOf(replayLog(fresh, [bid(18)]), () => 1)
    expect(first).toEqual({
      n: 1,
      seat: 1,
      call: { de: 'Achtzehn', en: '18', value: 18 },
      say: null,
    })
  })

  it('is gone as soon as a game has been named', () => {
    const named: Action = { type: 'declare', contract: contract(GRAND, { hand: true }) }
    expect(calls(pass, pass, bid(18), named)).toEqual([null, null, null])
  })
})

describe('the same cards once more', () => {
  it('begin with the first word, or with the first card of a Ramsch that was asked for', () => {
    expect(restarted(replayLog(fresh, [bid(18)]))).toEqual(fresh)
    const ramsch = passedOut(fresh)
    expect(ramsch.phase).toBe('play')
    expect(restarted(ramsch)).toEqual(ramsch)
  })

  it('can be played from another chair: everybody moves on, and the dealer with them', () => {
    const next = turned(fresh, 1)
    expect(next.hands).toEqual([fresh.hands[1], fresh.hands[2], fresh.hands[0]])
    expect([next.dealer, next.skat, next.rules]).toEqual([1, fresh.skat, PUB])
    expect(turned(turned(fresh, 1), 2)).toEqual(fresh)
  })
})

/** The table after these words and cards, if the learner is rearhand: 2 speaks first, 1 leads. */
const last = newGame(1, 0, undefined, PUB)
const tableAfter = (
  log: Action[],
  more: Partial<Deal> = {},
  base = last,
): Pick<TableState, 'deal' | 'game'> => ({
  deal: {
    base,
    log,
    moves: [],
    practice: null,
    scored: false,
    recorded: false,
    closed: false,
    talkLeft: 0,
    heard: [],
    quizAfter: [],
    lastQuiz: '',
    skip: false,
    given: false,
    settled: null,
    silent: null,
    chance: null,
    ...more,
  },
  game: replayLog(base, log),
})
const grandHand: Action = { type: 'declare', contract: contract(GRAND, { hand: true }) }
const mine: Action[] = [pass, bid(18), pass, grandHand]
const kontra: Action = { type: 'kontra', seat: 2 }
const lead: Action = { type: 'play', card: last.hands[1][0]! }
const NOTHING = { deal: null, game: null }

describe('who may still double', () => {
  it('is both regulars as soon as the learner has named a game, once', () => {
    expect(whoMayDouble(tableAfter(mine))).toEqual([1, 2])
    expect(whoMayDouble(tableAfter(mine, { settled: mine.length }))).toEqual([])
    expect(whoMayDouble(tableAfter(mine, { settled: mine.length - 1 }))).toEqual([1, 2])
    // Whoever has let the first card pass is not asked again, although they still hold ten cards.
    expect(whoMayDouble(tableAfter([...mine, lead]))).toEqual([])
    expect(whoMayDouble(tableAfter(mine.slice(0, 3)))).toEqual([])
    expect(whoMayDouble(NOTHING)).toEqual([])
  })

  it('is the declarer after a Kontra of the learner', () => {
    const theirs: Action[] = [bid(18), pass, pass, grandHand, { type: 'kontra', seat: 0 }]
    expect(whoMayDouble(tableAfter(theirs))).toEqual([2])
    expect(whoMayDouble(tableAfter([...theirs, { type: 're' }]))).toEqual([])
    // A Re that was not said before the next card is not asked for again.
    expect(whoMayDouble(tableAfter([...theirs, lead]))).toEqual([])
  })
})

describe('a Kontra against the learner', () => {
  it('waits for an answer, and a refused one is not asked for again', () => {
    const doubled = [...mine, kontra]
    expect(owesAnswer(tableAfter(mine))).toBe(false)
    expect(owesAnswer(tableAfter(doubled))).toBe(true)
    expect(owesAnswer(tableAfter(doubled, { silent: doubled.length }))).toBe(false)
    expect(owesAnswer(tableAfter([...doubled, lead], { silent: doubled.length }))).toBe(false)
    expect(owesAnswer(tableAfter([...doubled, { type: 're' }]))).toBe(false)
    expect(owesAnswer(NOTHING)).toBe(false)
  })

  it('waits as well if it was said before the position of a puzzle began', () => {
    expect(owesAnswer(tableAfter([], {}, replayLog(last, [...mine, kontra])))).toBe(true)
    expect(owesAnswer(tableAfter([], {}, replayLog(last, mine)))).toBe(false)
  })
})

describe('a row on the score sheet', () => {
  const givenUp = (c: Contract): SheetRow =>
    sheetRow(
      replayLog(last, [pass, bid(18), pass, { type: 'declare', contract: c }, { type: 'concede' }]),
    )

  it('says who played what, with which jacks, and what it cost', () => {
    const c = contract(GRAND, { hand: true })
    // The jack of clubs is missing: without one, game two, hand three, times 24, and a lost game counts twice.
    expect(givenUp(c)).toEqual({
      declarer: 0,
      contract: c,
      tops: 'without 1',
      won: false,
      score: -144,
      factor: 1,
    })
  })

  it('says nothing about jacks in a Null, and nothing at all if nobody played', () => {
    const c = contract(NULL, { hand: true })
    expect(givenUp(c)).toEqual({
      declarer: 0,
      contract: c,
      tops: '',
      won: false,
      score: -70,
      factor: 1,
    })
    const thrownIn = replayLog(newGame(1, 0), [pass, pass, pass])
    expect(sheetRow(thrownIn)).toEqual({
      declarer: null,
      contract: null,
      tops: '',
      won: false,
      score: 0,
      factor: 1,
    })
  })

  it('has a column for each of the three after a Ramsch, and nobody has won a game', () => {
    let g = passedOut(last)
    while (g.phase !== 'done') g = apply(g, legalActions(g)[0]!)
    const row = sheetRow(g)
    expect(row).toMatchObject({
      declarer: null,
      tops: '',
      won: false,
      score: 0,
      contract: { game: RAMSCH },
    })
    expect(row.ramsch).toEqual(g.ramsch!.result!.scores)
  })
})

it('the price of giving up tells nobody that the missing jack lies in the skat', () => {
  // Three jacks and all diamonds: the jack of diamonds is the only trump that is not in sight.
  const mineAll = parseCards('CJ SJ HJ DA D10 DK DQ D9 D8 D7')
  const others = parseCards('CA C10 CK CQ C9 C8 C7 SA S10 SK SQ S9 S8 S7 HA H10 HK HQ H9 H8 H7 DJ')
  const dealWith = (skat: Pair): GameState => {
    const rest = others.filter((c) => !skat.includes(c))
    return newGame(1, 2, { hands: [[...mineAll], rest.slice(0, 10), rest.slice(10)], skat })
  }
  const price = (skat: Pair): number =>
    priceOfGivingUp(
      replayLog(dealWith(skat), [
        pass,
        pass,
        bid(18),
        { type: 'declare', contract: contract(0, { hand: true }) },
      ]),
    )
  // With three, game four, hand five, times 9, twice.
  expect(price(pair('H7 H8'))).toBe(90)
  expect(price(pair('DJ H7'))).toBe(90)
})

describe('the points that are still needed', () => {
  /** Forehand has gone up to `value` on clubs without two, from the hand. The jack of spades lies in the skat. */
  const hands = [
    parseCards('HJ DJ CA C10 CK CQ C9 SA HA DA'),
    parseCards('CJ C8 C7 S10 SK SQ S9 H10 HK HQ'),
    parseCards('S8 S7 H9 H8 H7 D10 DK DQ D9 D8'),
  ] as const
  const dealt = {
    hands: [[...hands[0]], [...hands[1]], [...hands[2]]],
    skat: pair('SJ D7'),
  } satisfies Dealt
  const named = (c: Contract, value = 40): GameState =>
    replayLog(newGame(1, 2, dealt, PUB), [
      bid(value),
      { type: 'hold' },
      pass,
      pass,
      { type: 'declare', contract: c },
    ])

  it('are 61 as far as the ten cards in the hand show, and 90 once the skat has shown otherwise', () => {
    const g = named(contract(3, { hand: true }))
    expect(goalOf(g)).toBe(61)
    expect(goalOf(apply(g, { type: 'concede' }))).toBe(90)
  })

  it('are 90 as long as Schneider can still reach the bid, and no points help beyond that', () => {
    const over = (value: number): GameState =>
      apply(named(contract(3, { hand: true }), value), { type: 'concede' })
    // Without one, game two, hand three, Schneider four, times 12: 48.
    expect(goalOf(over(48))).toBe(90)
    expect(goalOf(over(50))).toBeNull()
  })

  it('are no matter in a Null and in a Ramsch, for nobody', () => {
    const g = named(contract(NULL, { hand: true, ouvert: true }))
    expect(goalOf(g)).toBeNull()
    expect(goalOf({ ...g, declarer: 1 })).toBeNull()
    expect(goalOf(passedOut(last))).toBeNull()
    expect(goalOf(last)).toBeNull()
  })

  it('are no matter for the defenders either once Schwarz has been announced', () => {
    const schwarz = contract(3, { hand: true, schneiderAnnounced: true, schwarzAnnounced: true })
    expect(goalOf({ ...named(schwarz), declarer: 1 })).toBeNull()
    expect(goalOf({ ...named(contract(3, { hand: true })), declarer: 1 })).toBe(60)
  })
})

it('an auction is skipped behind closed doors until the game has been named', () => {
  const skip = true
  expect(skipping(tableAfter([], { skip }))).toBe(true)
  expect(skipping(tableAfter(mine.slice(0, 3), { skip }))).toBe(true)
  expect(skipping(tableAfter([...mine.slice(0, 3), { type: 'pickup' }], { skip }))).toBe(true)
  expect(skipping(tableAfter(mine, { skip }))).toBe(false)
  expect(skipping(tableAfter([]))).toBe(false)
  expect(skipping(NOTHING)).toBe(false)
})
