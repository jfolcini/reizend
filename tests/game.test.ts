/** What a deal refuses, in which words, and what it offers. The rules of the tricks and the auction have files of their own. */
import { describe, expect, it } from 'vitest'

import {
  type Action,
  apply,
  type Card,
  type Contract,
  contract,
  declarerCards,
  type GameState,
  GRAND,
  type HouseRules,
  legalActions,
  NULL,
  newGame,
  OFFICIAL_RULES,
  type Pair,
  parseCards,
  RAMSCH,
  SUIT_GAMES,
  toAct,
  viewOf,
  whyNotDeclare,
} from '../src/engine/index.ts'

const CLUBS = SUIT_GAMES[3]!
const pair = (cards: string): Pair => parseCards(cards) as Pair

/** Seat 2 has dealt. Seat 0 leads and can take every trick with clubs. */
const DEALT = {
  hands: [
    parseCards('CJ SJ HJ DJ CA C10 CK CQ C9 C8'),
    parseCards('SA S10 SK SQ S9 S8 S7 HA H10 HK'),
    parseCards('HQ H9 H8 H7 DA D10 DK DQ D9 D8'),
  ] as [Card[], Card[], Card[]],
  skat: pair('D7 C7'),
}
const fresh = (rules: HouseRules = OFFICIAL_RULES): GameState => newGame(1, 2, DEALT, rules)
const go = (g: GameState, ...actions: Action[]): GameState => actions.reduce(apply, g)
const pass: Action = { type: 'pass' }

/** Seat 0 gets the game for this number. */
const auction = (value = 18): GameState =>
  go(fresh(), { type: 'bid', value }, { type: 'hold' }, pass, pass)
const pickedUp = (value = 18): GameState => go(auction(value), { type: 'pickup' })
const clubs: Action = { type: 'declare', contract: contract(CLUBS), discard: DEALT.skat }
const nobody = (ramsch: HouseRules['ramsch']): GameState =>
  go(fresh({ ...OFFICIAL_RULES, ramsch }), pass, pass, pass)
/** Everybody plays the first card that the rules allow. */
function playedOut(g: GameState): GameState {
  let h = g
  while (h.phase === 'play') h = apply(h, legalActions(h)[0]!)
  return h
}

/** A deal in each of the states it can be in. */
const STATES = {
  'in the auction': fresh(),
  'before the skat is picked up': auction(),
  'with the skat in hand': pickedUp(),
  'when cards are played': go(pickedUp(), clubs),
  'when it is over': playedOut(go(pickedUp(), clubs)),
  'when nobody wanted it': nobody('off'),
  'before the skat goes round': nobody('push'),
  'when the skat has been looked at': go(nobody('push'), { type: 'pickup' }),
  'in a Ramsch': nobody('plain'),
} satisfies Record<string, GameState>
type When = keyof typeof STATES

/** For each action: what is said in the states where there is no place for it. */
const OUT_OF_PLACE: readonly [action: Action, said: string, when: readonly When[]][] = [
  [
    pass,
    'The auction is over.',
    [
      'before the skat is picked up',
      'with the skat in hand',
      'when cards are played',
      'when it is over',
      'in a Ramsch',
    ],
  ],
  [
    { type: 'pickup' },
    'There is no skat to pick up now.',
    [
      'in the auction',
      'with the skat in hand',
      'when cards are played',
      'when it is over',
      'when nobody wanted it',
      'when the skat has been looked at',
      'in a Ramsch',
    ],
  ],
  [
    { type: 'push', cards: pair('C9 C8') },
    'Pick up the skat before you pass two cards on.',
    [
      'in the auction',
      'with the skat in hand',
      'when it is over',
      'before the skat goes round',
      'in a Ramsch',
    ],
  ],
  [
    { type: 'shove' },
    'There is nothing to pass on now.',
    [
      'in the auction',
      'before the skat is picked up',
      'when cards are played',
      'when it is over',
      'in a Ramsch',
    ],
  ],
  [
    { type: 'shove' },
    'You have looked at the skat, so you have to pass two cards on.',
    ['when the skat has been looked at'],
  ],
  [
    { type: 're' },
    'Re is the answer to a Kontra.',
    [
      'in the auction',
      'with the skat in hand',
      'when cards are played',
      'when it is over',
      'in a Ramsch',
    ],
  ],
  [
    clubs,
    'There is nothing to declare now.',
    [
      'in the auction',
      'when cards are played',
      'when it is over',
      'when nobody wanted it',
      'in a Ramsch',
    ],
  ],
  [
    { type: 'play', card: pair('CJ SJ')[0] },
    'No card can be played now.',
    ['in the auction', 'before the skat is picked up', 'with the skat in hand', 'when it is over'],
  ],
  [
    { type: 'concede' },
    'There is no game to concede.',
    [
      'in the auction',
      'with the skat in hand',
      'when it is over',
      'when nobody wanted it',
      'in a Ramsch',
    ],
  ],
]

describe('an action that comes at the wrong time', () => {
  it.each(
    OUT_OF_PLACE.flatMap(([action, said, when]) =>
      when.map((w) => [action.type, w, said, action] as const),
    ),
  )('%s, %s: %s', (_, when, said, action) => {
    const g = STATES[when]
    const before = structuredClone(g)
    expect(() => apply(g, action)).toThrow(new Error(said))
    expect(g).toEqual(before)
  })

  it('is a surrender when the second card is gone', () => {
    const g = go(STATES['when cards are played'], ...['CJ', 'S7', 'H7'].map(card), card('SJ'))
    expect(toAct(g)).toBe(1)
    expect(() => apply(g, { type: 'concede' })).toThrow(
      new Error('You can only concede while you still hold at least nine cards.'),
    )
  })
})

const card = (code: string): Action => ({ type: 'play', card: parseCards(code)[0]! })

describe('a deal', () => {
  it.each<[string, string]>([
    ['with a card twice and another one missing', 'D7 C8'],
    ['with a card too many', 'D7 C7 C8'],
    ['with a card too few', 'D7'],
  ])('is not begun %s', (_, skat) => {
    const dealt = { ...DEALT, skat: parseCards(skat) as Pair }
    expect(() => newGame(1, 2, dealt)).toThrow(new Error('A deal needs all 32 cards exactly once.'))
  })

  it('has no cards of a declarer before there is one', () => {
    expect(declarerCards(STATES['in the auction'])).toEqual([])
    expect(declarerCards(STATES['in a Ramsch'])).toEqual([])
    expect(declarerCards(STATES['before the skat is picked up'])).toHaveLength(12)
  })

  it('tells nobody that the skat was handed on, if it was not', () => {
    expect(viewOf(STATES['when cards are played'], 1).shoved).toEqual([])
  })
})

describe('a declaration', () => {
  const inHand = 'After picking up the skat you can no longer announce hand, Schneider or Schwarz.'
  const plain = contract(CLUBS)
  it.each<[string, Contract, string | null, string | null]>([
    ['two cards put away', plain, 'D7 C7', null],
    ['a hand game', { ...plain, hand: true }, 'D7 C7', inHand],
    ['Schneider announced', { ...plain, schneiderAnnounced: true }, 'D7 C7', inHand],
    ['Schwarz announced', { ...plain, schwarzAnnounced: true }, 'D7 C7', inHand],
    [
      'clubs played open',
      { ...plain, ouvert: true },
      'D7 C7',
      'Only Null can be played open after picking up the skat.',
    ],
    ['Null played open', contract(NULL, { ouvert: true }), 'D7 C7', null],
    ['nothing put away', plain, null, 'Put exactly two cards away.'],
    ['one card put away', plain, 'D7', 'Put exactly two cards away.'],
    ['three cards put away', plain, 'D7 C7 C8', 'Put exactly two cards away.'],
    ['the same card put away twice', plain, 'D7 D7', 'Put exactly two cards away.'],
    ['a card of somebody else put away', plain, 'D7 SA', 'You can only put away cards you hold.'],
    [
      'a Ramsch',
      contract(RAMSCH),
      'D7 C7',
      'Whoever plays alone names a suit, Grand or Null. A Ramsch begins when everybody has passed.',
    ],
  ])('with the skat in hand: %s', (_, wanted, discard, said) => {
    expect(
      whyNotDeclare(
        pickedUp(),
        wanted,
        discard?.split(' ').map((code) => parseCards(code)[0]!),
      ),
    ).toBe(said)
  })

  it('without the skat is a hand game', () => {
    expect(whyNotDeclare(auction(), plain)).toBe('Without the skat this has to be a hand game.')
    expect(whyNotDeclare(auction(), { ...plain, hand: true })).toBeNull()
  })

  it('of Null has to be worth the bid, and may be worth exactly that', () => {
    const cards = DEALT.skat
    expect(whyNotDeclare(pickedUp(23), contract(NULL), cards)).toBeNull()
    expect(whyNotDeclare(pickedUp(24), contract(NULL), cards)).toBe(
      'Null is worth 23, less than your bid of 24.',
    )
  })

  it.each<[bid: number, open: boolean[]]>([
    [18, [false, true]],
    [35, [false, true]],
    [36, [true]],
    [59, [true]],
    [60, []],
  ])('from the hand after %i: every trump game, and Null as far as it is worth it', (bid, open) => {
    const [first, ...rest] = legalActions(auction(bid))
    expect(first).toEqual({ type: 'pickup' })
    const offered = rest.map((a) => (a.type === 'declare' ? a.contract : null))
    expect(offered).toEqual([
      ...[...SUIT_GAMES, GRAND].map((game) => contract(game, { hand: true })),
      ...open.map((ouvert) => contract(NULL, { hand: true, ouvert })),
    ])
  })
})

describe('the end', () => {
  it('counts the tricks for the side that has taken them: an announced Schwarz is won with all ten', () => {
    const announced = contract(CLUBS, {
      hand: true,
      schneiderAnnounced: true,
      schwarzAnnounced: true,
    })
    const g = playedOut(go(auction(), { type: 'declare', contract: announced }))
    expect(g.tricks.every((t) => t.winner === 0)).toBe(true)
    expect(g.result).toMatchObject({ won: true })
  })

  it('is a lost game when the declarer gives up, whatever the points say', () => {
    const g = go(STATES['when cards are played'], { type: 'concede' })
    expect(g).toMatchObject({
      phase: 'done',
      result: { won: false, reason: 'The declarer gave up.' },
    })
    // With eleven, game twelve, times twelve: 144, and lost it counts double. Nothing is added for Schneider or Schwarz.
    expect(g.result).toMatchObject({
      declarerPoints: 60,
      schneider: false,
      schwarz: false,
      score: -288,
    })
  })

  it('leaves the points of a Null as they are when it is given up', () => {
    const wanted: Action = { type: 'declare', contract: contract(NULL), discard: pair('CA C10') }
    const g = go(pickedUp(), wanted, { type: 'concede' })
    expect(g.result).toMatchObject({ won: false, declarerPoints: 21, score: -46 })
  })
})
