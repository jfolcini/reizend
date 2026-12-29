import { describe, expect, it } from 'vitest'

import type { BidAdvice } from '../src/ai/types.ts'
import { reached, skipsAuction, strengthOf } from '../src/app/learn-next.ts'
import { openingText } from '../src/app/play/opening.ts'
import { reviewBid, reviewSkat } from '../src/app/play/review.ts'
import { DEFAULTS, type Progress } from '../src/app/progress.ts'
import {
  type Action,
  apply,
  type Card,
  contract,
  DIAMONDS,
  type GameState,
  GRAND,
  HEARTS,
  NULL,
  newGame,
  parseCards,
  type Seat,
  SPADES,
  viewOf,
} from '../src/engine/index.ts'

/** You sit in middlehand and call. ♣J ♠J ♦J with four hearts: a safe suit game worth 30, a Grand worth 72. */
const HANDS: [Card[], Card[], Card[]] = [
  parseCards('CJ SJ DJ H10 HK HQ H9 C10 CK D9'),
  parseCards('HJ HA H8 DA DK DQ D8 SA SK S7'),
  parseCards('CA CQ C9 C8 C7 S10 SQ S9 S8 D10'),
]
const deal = (): GameState =>
  newGame(1, 1, { hands: HANDS, skat: parseCards('H7 D7') as [Card, Card] })
const advice = (limit: number, ...games: [number, number, number, number][]): BidAdvice =>
  ({
    limit,
    games: games.map(([game, win, value, to]) => ({ game, win, value, limit: to })),
  }) as unknown as BidAdvice
const both = advice(72, [HEARTS, 0.99, 30, 30], [GRAND, 0.82, 72, 72])

describe('a word about a bid', () => {
  const v = viewOf(deal(), 0)
  it('rests on the safest game, not on the dearest', () => {
    const r = reviewBid(v, { type: 'pass' }, both)
    expect(r.verdict).toBe('mistake')
    expect(r.text).toContain('up to 30')
    expect(r.text).toContain('Hearts are worth 30 and would win about 99%')
    expect(r.text).not.toContain('72')
  })

  it('never says that a hand covers nothing', () => {
    const r = reviewBid(
      v,
      { type: 'pass' },
      advice(20, [HEARTS, 0.65, 20, 0], [SPADES, 0.5, 22, 0]),
    )
    expect(r.text).not.toMatch(/covers 0|up to 0|worth 0/)
  })

  it('leaves both ways open where only a bet on the skat goes on', () => {
    let g = deal()
    // Renate sits in rearhand here and Jupp in forehand; the numbers go up between you and him.
    const say = (a: Action): void => {
      g = apply(g, a)
    }
    for (let n = 0; g.bidding.value < 30 && n < 40; n++)
      say(
        g.bidding.turn === g.bidding.listener ? { type: 'hold' } : { type: 'bid', value: next(g) },
      )
    if (g.bidding.turn !== 0) say({ type: 'hold' })
    const w = viewOf(g, 0)
    expect(w.bidding.turn).toBe(0)
    // Hearts end at 30, the computer would go on to 33 and hope for the skat.
    const bet = advice(33, [HEARTS, 0.99, 30, 30])
    expect(reviewBid(w, { type: 'pass' }, bet).verdict).toBe('good')
    expect(reviewBid(w, { type: 'bid', value: 33 }, bet).verdict).toBe('good')
    // With the Grand in hand there is no bet: it carries the number.
    expect(reviewBid(w, { type: 'pass' }, both).verdict).toBe('mistake')
    expect(
      reviewBid(w, { type: 'bid', value: 33 }, advice(30, [HEARTS, 0.99, 30, 30])).verdict,
    ).toBe('slip')
  })
})

describe('hand games in the auction', () => {
  // Diamonds end at 18 with the skat and cover 27 from the hand. The question is a number in between.
  const at = (value: number): ReturnType<typeof viewOf> => {
    const g = newGame(1, 1, {
      hands: [
        parseCards('CJ HJ D10 DQ D9 D7 HA H10 S8 SK'),
        parseCards('SJ DJ H8 DA DK D8 HK HQ SA S7'),
        parseCards('CA CQ C9 C8 C7 S10 SQ S9 C10 CK'),
      ],
      skat: parseCards('H7 H9') as [Card, Card],
    })
    const v = viewOf(g, 0)
    return { ...v, bidding: { ...v.bidding, value } }
  }
  const byHand: BidAdvice = {
    ...advice(27, [DIAMONDS, 0.95, 18, 18]),
    hand: { game: DIAMONDS, win: 0.85, value: 27, from: 20 },
  }

  it('says what the same cards are worth without the skat', () => {
    const pass = reviewBid(at(18), { type: 'pass' }, byHand)
    expect(pass.verdict).toBe('good')
    expect(pass.text).toBe(
      'Careful, and fine. Diamonds cover 18 with the skat. From the hand it would have been 27, and that wins about 85% of the time.',
    )
    const go = reviewBid(at(18), { type: 'bid', value: 20 }, byHand)
    expect(go.verdict).toBe('best')
    expect(go.text).toBe(
      'Fine, if you leave the skat alone. With it diamonds cover 18 and no more.',
    )
  })

  it('counts the hand game among what the cards are good for', () => {
    const r = reviewBid(at(27), { type: 'pass' }, byHand)
    expect(r.text).toBe('Right to stop. This hand is good for 18, and from the hand for 27.')
  })

  it('tells somebody who picked up a skat that could not help what the bid asked for', () => {
    const v = { ...at(18), bid: 20, phase: 'skat' as const }
    const estimate = {
      contract: contract(DIAMONDS, { hand: true }),
      discard: null,
      value: 27,
      win: 0.85,
    }
    const r = reviewSkat(
      v,
      { type: 'pickup' },
      { pickup: false, hand: { ...estimate, expected: 15 }, pickupExpected: 2 },
    )
    expect(r.verdict).toBe('slip')
    expect(r.text).toBe(
      'With the skat diamonds are worth 18, too little for your 20. From the hand they are worth 27.',
    )
  })
})

const STEPS = [18, 20, 22, 23, 24, 27, 30, 33, 35]
const next = (g: GameState): number => STEPS.find((x) => x > g.bidding.value)!

describe('what a beginner finds at the table', () => {
  const at = (...done: string[]): Progress => ({
    ...DEFAULTS,
    done: Object.fromEntries(done.map((id) => [id, 1])),
  })
  it('is no auction before level 2, and beginners before level 3', () => {
    expect([skipsAuction(at()), strengthOf(at())]).toEqual([true, 'beginner'])
    expect([skipsAuction(at('lesson-karo')), strengthOf(at('lesson-karo'))]).toEqual([
      true,
      'beginner',
    ])
    expect([skipsAuction(at('lesson-herz')), strengthOf(at('lesson-herz'))]).toEqual([
      false,
      'beginner',
    ])
    expect([skipsAuction(at('lesson-pik')), strengthOf(at('lesson-pik'))]).toEqual([false, 'club'])
    expect(reached('karo', at('lesson-ouvert'))).toBe(true)
  })

  it('is what the learner has chosen, once there was a choice', () => {
    const p = at('lesson-kreuz')
    p.settings = { ...DEFAULTS.settings, strength: 'beginner', auction: 'skip' }
    expect([skipsAuction(p), strengthOf(p)]).toEqual([true, 'beginner'])
  })
})

describe('the sentence before the first card', () => {
  const played = (declarer: Seat, c = contract(HEARTS), pickedUp = true): GameState => ({
    ...deal(),
    phase: 'play',
    declarer,
    contract: c,
    pickedUp,
    skat: parseCards('D10 S7'),
  })
  it('says who plays what, and with whom you play', () => {
    expect(openingText(played(1))).toBe(
      'Renate plays **♥ hearts** alone. You and Jupp try to stop her.',
    )
    expect(openingText(played(2, contract(NULL)))).toMatch(
      /^Jupp plays \*\*Null\*\* and must not take/,
    )
    expect(openingText(played(0))).toBe(
      'You play **♥ hearts** alone and need 61 points. ♠7 ♦10 are put away and count for you.',
    )
    expect(openingText(played(0, contract(GRAND, { hand: true }), false))).toBe(
      'You play **Grand** alone with the skat closed and need 61 points. Only the jacks are trumps.',
    )
  })
})
