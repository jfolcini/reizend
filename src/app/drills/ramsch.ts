/** What the coach says about a card thrown away in a Ramsch. The numbers come with the question, the words from his rules. */
import type { PlayAdvice, PlayOption } from '../../ai/types.ts'
import { explainPlay, forecast, type MoveReview, reviewPlay, settle } from '../../coach/index.ts'
import { type Card, cardText, type View } from '../../engine/index.ts'
import { outcomeOf } from './gen/cards.ts'
import { type ThrowQuestion, throwsFrom } from './gen/ramsch.ts'
import { alsoFine, type CardOpinion } from './opinion.ts'

/** In how many more of 100 deals you pay after each card than after the best one. */
function payMore({ options }: PlayAdvice, best: PlayOption): Map<Card, number> {
  // A card that did a little better by luck is not behind.
  const more = (o: PlayOption): number =>
    Math.max(0, Math.round(100 * (forecast(best) - forecast(o))))
  return new Map(options.map((o) => [o.card, more(o)]))
}

const praises = ({ verdict }: MoveReview): boolean => verdict === 'best' || verdict === 'good'

export function opinionInRamsch(
  { view, advice }: Pick<ThrowQuestion, 'view' | 'advice'>,
  chosen: Card,
): CardOpinion {
  const review = reviewPlay(view, chosen, advice)
  const note = explainPlay(view, advice)
  const first = advice.options[0]!
  const best = first.card
  const behind = payMore(advice, first)
  const n = behind.get(chosen)!
  const outcome = outcomeOf(n)
  const why = review.parts?.why ?? ''
  const price = `After ${cardText(chosen)} you have to pay in about ${n} more of 100 deals.`
  return {
    outcome,
    text: outcome === 'right' ? why : [why, price].filter(Boolean).join(' '),
    best,
    behind,
    thinking:
      outcome === 'right' && chosen !== best
        ? [alsoFine(chosen, best, n), ...note.thinking]
        : note.thinking,
    saying: review.saying ?? note.saying ?? null,
  }
}

/** The best card may be this much behind the luckiest one, if a rule speaks for it. */
const LUCK = 0.02

/**
 * There is something to choose, and the coach can explain it: he praises exactly the cards whose number says that they are
 * right, and has a reason against every other one.
 */
function isFair(view: View, legal: readonly Card[], advice: PlayAdvice): boolean {
  const best = advice.options[0]!
  if (advice.options.some((o) => forecast(o) - forecast(best) > LUCK)) return false
  const more = payMore(advice, best)
  const outcomes = legal.map((c) => outcomeOf(more.get(c)!))
  const count = (o: string): number => outcomes.filter((x) => x === o).length
  if (
    count('wrong') < Math.min(2, Math.ceil(legal.length / 3)) ||
    count('right') > legal.length / 2
  )
    return false
  return legal.every((c, i) => {
    const review = reviewPlay(view, c, advice)
    const why = review.parts?.why ?? ''
    // Numbers are on the cards already. A text that has nothing but numbers is no reason.
    return (
      praises(review) === (outcomes[i] === 'right') && why !== '' && !why.includes('simulation')
    )
  })
}

/** The first fair question from this seed on. */
export function throwQuestion(seed: number, step: number): ThrowQuestion {
  const all = throwsFrom(seed, step)
  for (;;) {
    const q = all.next().value
    const advice = settle(q.view, q.advice)
    if (isFair(q.view, q.legal, advice)) return { ...q, advice }
  }
}
