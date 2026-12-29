/** One hand, three readings: the same ten cards sorted as a suit game, a Grand and a Null. */
import { computed, shallowRef } from 'vue'

import {
  type Card,
  contract,
  type Game,
  GRAND,
  gameValue,
  isTrump,
  NULL,
  nullHoles,
  parseCards,
  RA,
  rankOf,
  type Suit,
  signed,
  sortHand,
  suitOf,
} from '../../engine/index.ts'
import { Both, SuitName } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export interface Group {
  label: string
  cards: Card[]
  good: boolean
}

/**
 * Side cards that win by leading the suit from the top. If the unbroken run from the ace is at least as long as the
 * number of cards the others can have, everything below it wins as well.
 */
function runners(hand: readonly Card[], suit: Suit): Card[] {
  const mine = hand.filter((c) => suitOf(c) === suit && rankOf(c) <= RA).toSorted((a, b) => b - a)
  let top = 0
  while (top < mine.length && rankOf(mine[top]!) === RA - top) top++
  return top >= 7 - mine.length ? mine : mine.slice(0, top)
}

/** Sorts a hand into the groups a player sees at a glance. */
export function readHand(hand: readonly Card[], game: Game): Group[] {
  const sorted = sortHand(hand, game)
  if (game === NULL) {
    const holes = nullHoles(hand)
    return [
      {
        label: 'You can always go under',
        cards: sorted.filter((c) => !holes.includes(c)),
        good: true,
      },
      { label: 'Can be caught', cards: sorted.filter((c) => holes.includes(c)), good: false },
    ]
  }
  const trumps = sorted.filter((c) => isTrump(c, game))
  const side = sorted.filter((c) => !isTrump(c, game))
  const run = side.filter((c) => runners(hand, suitOf(c)).includes(c))
  return [
    {
      label: trumps.length === 1 ? '1 trump' : `${trumps.length} trumps`,
      cards: trumps,
      good: true,
    },
    {
      label: game === GRAND ? 'Runs from the top' : 'Wins beside the trumps',
      cards: run,
      good: true,
    },
    { label: 'Loses tricks', cards: side.filter((c) => !run.includes(c)), good: false },
  ]
}

/** Measured, not estimated: see `READINGS`. */
interface Measured {
  /** Games won out of 100. */
  win: number
  /** Average on a pub score sheet: the value if won, minus twice the value if lost. */
  average: number
}

export interface Reading {
  cards: string
  suit: Suit
  /** What a regular says about the hand as a suit game, a Grand and a Null. */
  says: [string, string, string]
  results: [Measured, Measured, Measured]
}

/**
 * Results: 1,000 deals per game with these ten cards in forehand. A random skat is picked up, the best two cards for that
 * game are put away (fitted evaluator), and three sampling players who do not see each other's cards play it out
 * (lab/lesson-grand.sh, 8 layouts per decision). Standard error 1 to 2 wins out of 100.
 */
export const READINGS: readonly Reading[] = [
  {
    cards: 'CJ HJ SA S10 SK S9 S7 HA H8 D8',
    suit: 2,
    says: [
      'Seven trumps and an ace. It hardly ever fails, and it pays 22.',
      'Two trumps, but the spades run by themselves: ♠A and ♠10 clear the suit and the small ones win too. A little riskier, and twice the money.',
      'Five spades with the ace are safe here, because a lower one is always left. ♣J, the hearts and ♦8 are not.',
    ],
    results: [
      { win: 99.4, average: 24 },
      { win: 97, average: 48 },
      { win: 27, average: -28 },
    ],
  },
  {
    cards: 'HJ DJ H10 H9 H8 H7 D8 D7 S7 C9',
    suit: 1,
    says: [
      'Six trumps look like a game, and it is a coin toss. Both black jacks and ♥A are out, and there is no ace beside them.',
      'Not one card runs from the top. The value is high because so much is missing.',
      'The same small cards are now the best you can hold. One hole, ♣9, and you may put it into the skat.',
    ],
    results: [
      { win: 50, average: -17 },
      { win: 17, average: -105 },
      { win: 94, average: 19 },
    ],
  },
  {
    cards: 'SJ DJ C10 CQ C9 C8 C7 HA H9 D10',
    suit: 3,
    says: [
      'Length is what counts here: seven trumps wear the others down, although the best ones are missing.',
      'As a side suit without its ace the clubs are five losers. Two jacks do not repair that.',
      'Jacks and tens in short suits wherever you look. No.',
    ],
    results: [
      { win: 97, average: 23 },
      { win: 48, average: -25 },
      { win: 11, average: -38 },
    ],
  },
]

export const ThreeReadings = component(() => {
  const k = shallowRef(0)
  const tab = shallowRef(0)
  const hand = computed(() => parseCards(READINGS[k.value]!.cards))
  return () => {
    const r = READINGS[k.value]!
    const games: Game[] = [r.suit, GRAND, NULL]
    const game = games[tab.value]!
    const o = r.results[tab.value]!
    const value = gameValue(hand.value, contract(game)).value
    return glossed(
      <div class="table tr">
        <fieldset class="seg tr-tabs" aria-label="Read the hand as">
          {games.map((g, i) => (
            <button
              type="button"
              key={g}
              aria-pressed={i === tab.value}
              onClick={() => {
                tab.value = i
              }}
            >
              {g === GRAND ? 'Grand' : g === NULL ? 'Null' : <SuitName suit={g as Suit} plain />}
            </button>
          ))}
        </fieldset>
        <div class="tr-groups">
          {readHand(hand.value, game).map((x) => (
            <div key={x.label} class={x.good ? 'tr-group' : 'tr-group bad'}>
              <p>{x.label}</p>
              {x.cards.length > 0 ? (
                <Hand
                  cards={x.cards}
                  size="clamp(46px, 13.5vw, 60px)"
                  align="left"
                  label={x.label}
                />
              ) : (
                <p class="tr-none">none</p>
              )}
            </div>
          ))}
        </div>
        <dl class="tr-facts num">
          <div>
            <dt>Worth</dt>
            <dd>{value}</dd>
          </div>
          <div>
            <dt>Wins, of 100</dt>
            <dd>{o.win > 99 ? '>99' : o.win}</dd>
          </div>
          <div>
            <dt>Per deal</dt>
            <dd>{signed(o.average)}</dd>
          </div>
        </dl>
        <p class="tr-says" aria-live="polite">
          {rich(r.says[tab.value]!)}
        </p>
        <button
          type="button"
          class="btn"
          onClick={() => {
            k.value = (k.value + 1) % READINGS.length
            tab.value = 0
          }}
        >
          <Both en="Another hand" de="Ein anderes Blatt" />
        </button>
      </div>,
    )
  }
})
