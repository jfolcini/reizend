/** The exercises of level 8: every question is what it says, and every answer gets a reason. */
import { describe, expect, it } from 'vitest'

import type { KontraAdvice } from '../src/ai/types.ts'
import { doubling, kontraQuestion, stillOut } from '../src/app/drills/gen/ramsch.ts'
import { opinionInRamsch, throwQuestion } from '../src/app/drills/ramsch.ts'
import { explainKontra } from '../src/coach/index.ts'
import {
  type Card,
  cardText,
  isFull,
  isJack,
  isTrump,
  leadOf,
  NULL,
  RAMSCH,
  type Seat,
  suitOf,
  toAct,
  whyNotKontra,
} from '../src/engine/index.ts'

const numbers = (n: number): number[] => Array.from({ length: n }, (_, i) => i)
/** Made once: every one of them has been played out a thousand times. */
const THROWS = [1, 2, 3].flatMap((step) =>
  numbers(12).map((seed) => ({
    at: `seed ${seed}, step ${step}`,
    step,
    q: throwQuestion(seed, step),
  })),
)
const KONTRAS = [1, 2].flatMap((step) =>
  numbers(120).map((seed) => ({
    at: `seed ${seed}, step ${step}`,
    step,
    q: kontraQuestion(seed, step),
  })),
)
const SEATS: readonly Seat[] = [0, 1, 2]
const clean = (text: string): void =>
  expect(text).not.toMatch(/undefined|null|NaN|\[object|\s{2,}|\s[,.:;]|\.\.|, \.|!/)

describe('which card is the danger', () => {
  it('asks when you cannot follow suit in a Ramsch and hold a full', () => {
    for (const {
      at,
      step,
      q: { state, hand, legal },
    } of THROWS) {
      expect(state.contract?.game, at).toBe(RAMSCH)
      expect(toAct(state), at).toBe(0)
      const led = leadOf(state.trick[0]!, RAMSCH)
      expect(hand.some((c) => leadOf(c, RAMSCH) === led)).toBe(false)
      expect(legal.length, at).toBe(hand.length)
      const fulls = hand.filter(isFull).length
      expect(fulls, at).toBeGreaterThan(0)
      expect(fulls, at).toBeLessThan(hand.length)
      if (step === 1) expect(fulls, at).toBe(1)
      if (step === 2) expect(fulls, at).toBeGreaterThan(1)
      if (step < 3) expect(state.trick, at).toHaveLength(2)
    }
  })

  it('is the same question for the same seed', () => {
    expect(throwQuestion(0, 1)).toEqual(THROWS[0]!.q)
  })

  it('shows exactly the cards that others may still hold in your suits', () => {
    for (const {
      q: { state, view, hand },
    } of THROWS) {
      const elsewhere = [...state.hands[1], ...state.hands[2], ...state.skat]
      const rows = stillOut(view)
      expect(new Set(rows.map((r) => r.suit))).toEqual(
        new Set(hand.filter((c) => !isJack(c)).map((c: Card) => suitOf(c))),
      )
      for (const { suit, cards } of rows)
        expect(new Set(cards)).toEqual(
          new Set(elsewhere.filter((c) => suitOf(c) === suit && !isJack(c))),
        )
    }
  })

  it('gets a verdict and a reason for every card, and both follow from the number on it', () => {
    const seen = { fine: 0, wrong: 0, named: 0 }
    for (const { q, at } of THROWS) {
      const best = q.advice.options[0]!.card
      const outcomes = q.legal.map((c) => opinionInRamsch(q, c).outcome)
      expect(outcomes, at).toContain('wrong')
      expect(outcomes.filter((x) => x === 'right').length, at).toBeLessThanOrEqual(
        q.legal.length / 2,
      )
      for (const c of q.legal) {
        const o = opinionInRamsch(q, c)
        const where = `${at}, ${cardText(c)}: ${o.text}`
        clean(o.text)
        expect(o.text.length, where).toBeGreaterThan(20)
        const n = o.behind.get(c)!
        expect(o.outcome, where).toBe(n <= 3 ? 'right' : n >= 7 ? 'wrong' : 'close')
        expect(o.best, where).toBe(best)
        // One measure: the number in the text is the one on the card, and it says whose number it is.
        const [, card, said] =
          /After (\S+) you have to pay in about (\d+) more of 100 deals\.$/.exec(o.text) ?? []
        if (o.outcome === 'right') expect(said, where).toBeUndefined()
        else {
          seen.wrong++
          expect([card, Number(said)], where).toEqual([cardText(c), n])
          // The coach would tell the price in points, or not in numbers at all.
          expect(o.text, where).not.toMatch(/on average|more likely/i)
        }
        // A text that names the card to throw instead names the best one.
        const instead = /(\S+) was the (?:card to be rid of|one to throw)/.exec(o.text)?.[1]
        if (instead) {
          seen.named++
          expect(instead, where).toBe(cardText(best))
        }
        // An accepted card is fine in the thoughts as well.
        const fine = /^\S+ is fine/.test(o.thinking[0]!)
        expect(fine, where).toBe(o.outcome === 'right' && c !== best)
        if (fine) seen.fine++
      }
    }
    expect(seen.wrong).toBeGreaterThan(100)
    expect(seen.fine).toBeGreaterThan(2)
    expect(seen.named).toBeGreaterThan(10)
  })
})

describe('Kontra or not', () => {
  it('asks a defender who may still say it, about a suit game or a Grand', () => {
    for (const {
      q: { state, view, hand },
    } of KONTRAS) {
      expect(hand).toHaveLength(10)
      expect(state.declarer).not.toBe(0)
      expect(state.contract!.game).not.toBe(NULL)
      expect(whyNotKontra(view)).toBeNull()
      for (const s of SEATS) expect(state.hands[s]).toHaveLength(10)
    }
  })

  it('wants a Kontra in every other question, so that no answer is always right', () => {
    for (const step of [1, 2]) {
      const all = KONTRAS.filter((x) => x.step === step)
      const wants = all.filter((x) => x.q.advice.say).length / all.length
      expect(wants, `step ${step}`).toBeGreaterThan(0.4)
      expect(wants, `step ${step}`).toBeLessThan(0.6)
    }
  })

  it('often tempts to say it with cards that are no reason: three aces, or the jack of clubs with one trump beside it', () => {
    let tempting = 0
    let silent = 0
    for (const {
      q: { hand, state, advice },
    } of KONTRAS) {
      if (advice.say) continue
      silent++
      const { game } = state.contract!
      const aces = hand.filter((c) => c % 8 === 6 && !isTrump(c, game)).length
      const trumps = hand.filter((c) => isTrump(c, game)).length
      if (aces >= 3 || (cardText(hand[0]!) === '♣J' && trumps <= 2)) tempting++
    }
    expect(tempting / silent).toBeGreaterThan(0.5)
    expect(tempting / silent).toBeLessThan(0.95)
  })

  it('keeps what the steps promise: beyond doubt on the first, nearer to the line on the second, never on it', () => {
    for (const { q, at, step } of KONTRAS) {
      const { say, declarerWins, even } = q.advice
      const off = 100 * (say ? even - declarerWins : declarerWins - even)
      if (step === 1) expect(off, at).toBeGreaterThanOrEqual(say ? 20 : 13)
      else expect(off > 6.9 && off < 20, at).toBe(true)
    }
  })

  const advice = (declarerWins: number): KontraAdvice => ({
    say: declarerWins < 0.55,
    declarerWins,
    even: 2 / 3,
    samples: 0,
  })

  it('is right if the computer player would say it, and wrong otherwise', () => {
    expect([true, false].map((said) => doubling(said, advice(0.4)).outcome)).toEqual([
      'right',
      'wrong',
    ])
    expect([true, false].map((said) => doubling(said, advice(0.8)).outcome)).toEqual([
      'wrong',
      'right',
    ])
  })

  it('gets a reason from the hand', () => {
    for (const { q } of KONTRAS)
      for (const won of [0.3, 0.9]) {
        const reason = explainKontra(q.view, advice(won)).reasons[0]!.text
        expect(reason.length).toBeGreaterThan(20)
        clean(reason)
      }
  })
})
