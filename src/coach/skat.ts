/** Look at the skat, or play as it is. Section 3 of docs/knowledge.md. */
import type { SkatAdvice } from '../ai/types.ts'
import {
  cap,
  contract,
  GRAND,
  gameValue,
  isJack,
  list,
  NULL,
  RA,
  rankOf,
  type View,
} from '../engine/index.ts'
import { half, handCount, isForehand, pct, valueReason } from './hands.ts'
import type { CoachNote, Reason } from './types.ts'
import { count, gameName } from './words.ts'

type Hand = NonNullable<SkatAdvice['hand']>

/**
 * "With the skat clubs are worth 24, too little for your 27. From the hand they are worth 36." Null if the same game with the skat covers the
 * bid as well. Then there is something to decide.
 */
export function tooCheapWithSkat(v: View, hand: Hand): string | null {
  const { game, ouvert } = hand.contract
  const { value } = gameValue(v.hand, contract(game, { ouvert }))
  if (value >= v.bid) return null
  const [what, they] =
    game < GRAND ? [`${gameName(game)} are`, 'they are'] : [`a ${gameName(game)} is`, 'it is']
  return `With the skat ${what} worth ${value}, too little for your ${v.bid}. From the hand ${they} worth ${hand.value}.`
}

/** What the count of the hand says about playing without the skat. */
function countReason(v: View, hand: Hand): Reason | null {
  const { game } = hand.contract
  const c = handCount(v.hand, game, isForehand(v))
  if (!c) return null
  const total = `**${half(c.total)}**`
  if (game === GRAND) {
    const jacks = v.hand.filter(isJack).length
    const aces = v.hand.filter((x) => rankOf(x) === RA).length
    const strong = list([
      ...(jacks ? [count(jacks, 'jack')] : []),
      ...(aces ? [count(aces, 'ace')] : []),
    ])
    const { value } = gameValue(v.hand, contract(GRAND))
    return {
      id: 'rule-of-five',
      text: `Rule of five: the hand counts ${total}, and six is a Grand. ${cap(strong)} need no repair, so leave the skat: ${hand.value} instead of ${value}.`,
      weight: 0.7,
    }
  }
  const mark =
    c.total >= 11
      ? 'From eleven on a hand game usually brings more than two new cards.'
      : c.total >= 9
        ? `Players start thinking about a hand game at nine, and this one wins about ${pct(hand.win)} of the time without the skat.`
        : `Nine is the usual mark for a hand game, but this one wins about ${pct(hand.win)} of the time without the skat.`
  return {
    id: 'hand-count',
    text: `The hand counts ${total} for ${gameName(game)}. ${mark}`,
    weight: 0.7,
  }
}

/** Hand game or pick up? */
export function explainSkat(v: View, advice: SkatAdvice): CoachNote {
  const { hand } = advice
  if (advice.pickup || !hand)
    return {
      headline: 'Pick up the skat',
      reasons: [
        {
          id: 'pick-up',
          text: 'Two more cards to choose from, two bad ones away and their points in safety. That is worth more than the extra step for a hand game.',
          weight: 0.7,
        },
      ],
      thinking: [
        'Is the hand strong enough to play as it is? Not without a doubt.',
        'Then I take the two cards.',
      ],
    }
  const { game } = hand.contract
  const forBid = tooCheapWithSkat(v, hand)
  const value: Reason =
    game === NULL
      ? {
          id: 'value',
          text: `*${gameValue(v.hand, hand.contract).spoken}*. Without a look at the skat a Null is worth 35 instead of 23, open 59 instead of 46.`,
          weight: 0.6,
        }
      : valueReason(v.hand, hand.contract, ' Hand adds one step.')
  return {
    headline: `Leave the skat, play ${gameName(game)} hand`,
    reasons: [
      forBid ? { id: 'hand-for-the-bid', text: forBid, weight: 0.9 } : null,
      countReason(v, hand),
      { ...value, saying: 'hand-allerhand' },
    ].filter((r) => r !== null),
    thinking: forBid
      ? [
          `I have bid ${v.bid}. What covers that? With the skat this game does not, from the hand it does.`,
          `And it wins about ${pct(hand.win)} of the time as it is. So the two cards stay where they are.`,
        ]
      : [
          `What would the skat give me? The hand already wins ${pct(hand.win)} of the time.`,
          'So I take the extra step and leave the two cards where they are.',
        ],
    saying: 'hand-allerhand',
  }
}
