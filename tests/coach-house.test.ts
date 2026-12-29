/** The coach in the games of the pub: Ramsch with and without the push, Kontra and Re. */
import { describe, expect, it } from 'vitest'

import { pushAction, SimpleAi } from '../src/ai/simple.ts'
import type { KontraAdvice } from '../src/ai/types.ts'
import {
  explainKontra,
  explainPlay,
  explainPush,
  reviewKontra,
  reviewPlay,
  reviewPush,
  situation,
} from '../src/coach/index.ts'
import { matadorsNeeded, sureTrumpTricks } from '../src/coach/kontra.ts'
import {
  apply,
  contract,
  deal,
  type GameState,
  type HouseRules,
  legalActions,
  newGame,
  parseCards,
  type Seat,
  toAct,
  viewOf,
  whyNotKontra,
  whyNotRe,
} from '../src/engine/index.ts'

const SEATS = [0, 1, 2] as const
const start = (seed: number, rules: HouseRules): GameState => {
  const dealer = (seed % 3) as Seat
  return newGame(seed, dealer, deal(seed, dealer), rules)
}
/** Everybody passes. */
function ramsch(seed: number, kind: 'plain' | 'push'): GameState {
  let g = start(seed, { kontra: 'off', ramsch: kind })
  while (g.phase === 'bidding') g = apply(g, { type: 'pass' })
  return g
}

describe('a Ramsch', () => {
  it.each(['plain', 'push'] as const)(
    'has a note and a review for every decision (%s)',
    async (kind) => {
      const ai = new SimpleAi()
      for (let seed = 0; seed < 40; seed++) {
        let g = ramsch(seed, kind)
        while (g.phase !== 'done') {
          const v = viewOf(g, toAct(g)!)
          const facts = situation(v)
          expect(facts.length).toBeGreaterThanOrEqual(3)
          expect(facts.length).toBeLessThanOrEqual(6)
          if (g.phase === 'push') {
            const a = await ai.push(v)
            expect(explainPush(v, a).reasons.length).toBeGreaterThan(0)
            for (const x of legalActions(g)) expect(reviewPush(v, x, a).text).not.toBe('')
            g = apply(g, pushAction(a))
            continue
          }
          const a = await ai.play(v)
          expect(explainPlay(v, a).headline).not.toBe('')
          for (const o of a.options) expect(reviewPlay(v, o.card, a).text).not.toBe('')
          g = apply(g, { type: 'play', card: a.options[0]!.card })
        }
      }
    },
  )
})

describe('Kontra and Re', () => {
  it('counts the trump tricks nobody can take away', () => {
    const sure = (cards: string): number => sureTrumpTricks(parseCards(cards), 1)
    expect(sure('CJ')).toBe(1)
    expect(sure('CJ SJ')).toBe(2)
    expect(sure('SJ')).toBe(0)
    expect(sure('SJ H7')).toBe(1)
    expect(sure('HJ H9 H7')).toBe(1)
    expect(sure('HA H10')).toBe(0)
    expect(sure('CJ HA H9')).toBe(1)
  })

  it('knows how many matadors cover a bid', () => {
    expect(matadorsNeeded(contract(1), 20)).toBe(1)
    expect(matadorsNeeded(contract(1), 33)).toBe(3)
    expect(matadorsNeeded(contract(1, { hand: true }), 33)).toBe(2)
    expect(matadorsNeeded(contract(4), 48)).toBe(1)
    expect(matadorsNeeded(contract(4), 50)).toBe(2)
  })

  it('has a note and a review wherever somebody may double', async () => {
    const ai = new SimpleAi()
    let seen = 0
    for (let seed = 0; seed < 200; seed++) {
      let g = start(seed, { kontra: 'anyone', ramsch: 'off' })
      while (g.phase !== 'play' && g.phase !== 'done')
        g = apply(g, await ai.act(viewOf(g, toAct(g)!)))
      if (g.phase === 'done') continue
      for (const declarerWins of [0.3, 0.6, 0.7, 0.9]) {
        const a: KontraAdvice = { say: declarerWins < 0.6, declarerWins, even: 2 / 3, samples: 50 }
        for (const s of SEATS) {
          const v = viewOf(g, s)
          if (whyNotKontra(v) !== null) continue
          seen++
          expect(explainKontra(v, a).reasons.length).toBeGreaterThan(0)
          for (const said of [true, false]) expect(reviewKontra(v, said, a).text).not.toBe('')
          const doubled = viewOf(apply(g, { type: 'kontra', seat: s }), g.declarer!)
          expect(whyNotRe(doubled)).toBeNull()
          const re: KontraAdvice = { ...a, say: declarerWins > 0.75 }
          expect(explainKontra(doubled, re).reasons.length).toBeGreaterThan(0)
          for (const said of [true, false])
            expect(reviewKontra(doubled, said, re).text).not.toBe('')
        }
      }
    }
    expect(seen).toBeGreaterThan(400)
  })
})
