/**
 * The rule that a review quotes. A learner test found the coach telling somebody to do what they had just been criticized
 * for, because one rule text stood for two pieces of advice. So every rule is written down a second time in helpers/rules.ts,
 * as a question that a card can answer, and no rule may be quoted against a card that does what it says.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import type { PlayAdvice } from '../src/ai/types.ts'
import { reviewPlay } from '../src/coach/index.ts'
import { MAXIMS } from '../src/coach/play.ts'
import { readRamsch } from '../src/coach/ramschRead.ts'
import { RAMSCH_MAXIMS } from '../src/coach/ramschRules.ts'
import { read } from '../src/coach/read.ts'
import { legalCards, RAMSCH, toAct, type View, viewOf } from '../src/engine/index.ts'
import { DOES, DOES_IN_RAMSCH } from './helpers/rules.ts'
import { played } from './properties/arbitraries.ts'
import { forAll } from './properties/property.ts'

/** Any card may come out on top: a rule has to fit whatever the simulation says. */
const results = fc.array(
  fc.record(
    { win: fc.double({ min: 0, max: 1, noNaN: true }), points: fc.integer({ min: 0, max: 120 }) },
    { noNullPrototype: true },
  ),
  { minLength: 12, maxLength: 12 },
)
function made(v: View, numbers: readonly { win: number; points: number }[]): PlayAdvice {
  const { game } = v.contract!
  const options = legalCards(v.hand, v.trick, game)
    .map((card, i) => {
      const { win, points } = numbers[i]!
      return { card, win, points, score: game === RAMSCH ? 100 * win - points : win }
    })
    .toSorted((a, b) => b.score - a.score)
  return { options, samples: 90 }
}

describe('the rule that a review quotes', () => {
  it('is written down as a question here', () => {
    expect(Object.keys(DOES).toSorted()).toEqual(MAXIMS.map((m) => m.id).toSorted())
    expect(Object.keys(DOES_IN_RAMSCH).toSorted()).toEqual(
      RAMSCH_MAXIMS.map((m) => m.id).toSorted(),
    )
  })

  forAll(
    'never recommends what was just criticized',
    [played({ stop: 'play', jumps: false, sense: true }), results],
    ({ game }, numbers) => {
      const v = viewOf(game, toAct(game)!)
      const advice = made(v, numbers)
      for (const { card } of advice.options) {
        const r = reviewPlay(v, card, advice)
        expect(r.broke?.length ?? 0).toBeLessThanOrEqual(1)
        for (const id of r.broke ?? []) {
          const did =
            v.contract!.game === RAMSCH
              ? DOES_IN_RAMSCH[id]!(readRamsch(v), card)
              : DOES[id]!(read(v), card)
          if (did) throw new Error(`${id} asks for what was played, ${card}: "${r.text}"`)
        }
      }
    },
    { runs: 40 },
  )
})
