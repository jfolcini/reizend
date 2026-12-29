/** Twelve cards, two have to go, Null is announced. Shows the holes that are left and what they cost. */
import { computed, shallowRef } from 'vue'

import {
  type Card,
  cardsCode,
  cardText,
  NULL,
  nullHoles,
  parseCards,
  sortHand,
} from '../../engine/index.ts'
import { Label, Nth } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { Scope } from '../gloss.tsx'
import { rich } from '../rich.tsx'

export interface NullHand {
  cards: string
  /**
   * Games lost out of 100 without these two cards when somebody else leads. Measured like the chart of holes: 3,000 deals per
   * pair, half from each seat (lab/lesson-grand.sh), standard error at most 1.
   */
  lost: Readonly<Record<string, number>>
  why: string
}

export const NULL_HANDS: readonly NullHand[] = [
  {
    cards: 'CA CK C10 C9 C7 S9 HQ H8 H7 DJ D8 D7',
    lost: { 'S9 HQ': 1, 'CA S9': 8, 'CA HQ': 41 },
    why: 'The ace and king of clubs look terrible and are harmless: three lower clubs stand under them. The danger is in the short suits.',
  },
  {
    cards: 'CJ C10 C8 C7 SA S9 S8 S7 HK H9 H7 D10',
    lost: { 'HK D10': 4, 'SA D10': 18, 'SA HK': 54 },
    why: '♠A is the highest card in the hand and the least of its worries. It is the fourth of its suit, so somebody has to lead spades four times to catch it. ♦10 stands alone and ♥K has only two cards under it. Those are caught much sooner.',
  },
  {
    cards: 'CQ C10 C7 S10 S8 S7 H9 H8 H7 DK D8 D7',
    lost: { 'CQ DK': 26, 'CQ C10': 32, 'C10 DK': 39 },
    why: 'Three cards are too high for their place, and only two can go. The one that hurts least is ♣10. It stays, and with it the hole “7 10” from the chart.',
  },
]

export interface NullChoice {
  holes: Card[]
  /** Games lost out of 100, if that was measured. */
  lost: number | undefined
  /** As good as the best pair, as far as anybody can measure. */
  good: boolean
}
/** Differences up to this are noise. */
const CLOSE = 3

export const bestOf = (h: NullHand): { away: Card[]; lost: number } => {
  const [pair, lost] = Object.entries(h.lost).toSorted(([, a], [, b]) => a - b)[0]!
  return { away: parseCards(pair), lost }
}

export function judgeDiscard(h: NullHand, away: readonly Card[]): NullChoice {
  const pair = cardsCode(sortHand([...away], NULL))
  const lost = Object.entries(h.lost).find(
    ([cards]) => cardsCode(sortHand(parseCards(cards), NULL)) === pair,
  )?.[1]
  return {
    holes: nullHoles(
      parseCards(h.cards).filter((c) => !away.includes(c)),
      [...away],
    ),
    lost,
    good: lost !== undefined && lost - bestOf(h).lost <= CLOSE,
  }
}

const list = (cards: readonly Card[]): string =>
  cards.map((c) => cardText(c)).join(cards.length === 2 ? ' and ' : ', ')

export const NullDiscard = component(() => {
  const k = shallowRef(0)
  const picked = shallowRef<Card[]>([])
  const shown = shallowRef(false)
  const cards = computed(() => sortHand(parseCards(NULL_HANDS[k.value]!.cards), NULL))
  const head = useFocusOn<HTMLParagraphElement>(
    () => k.value,
    () => true,
    true,
  )
  return () => {
    const h = NULL_HANDS[k.value]!
    const mine = shown.value ? judgeDiscard(h, picked.value) : undefined
    const best = bestOf(h)
    return (
      <Scope class="quiz nd" page={k.value}>
        <p class="count num">
          <Nth what="Hand" n={k.value + 1} of={NULL_HANDS.length} side />
        </p>
        <p class="q" ref={head} tabindex={-1}>
          You have picked up the skat, you are going to play Null, and somebody else leads. Which
          two cards go into the skat?
        </p>
        <div class="cards">
          <Hand
            cards={mine ? cards.value.filter((c) => !picked.value.includes(c)) : cards.value}
            size={62}
            align="left"
            picked={mine ? mine.holes : picked.value}
            onPick={
              shown.value
                ? undefined
                : (c) => {
                    picked.value = picked.value.includes(c)
                      ? picked.value.filter((x) => x !== c)
                      : [...picked.value.slice(-1), c].slice(-2)
                  }
            }
          />
        </div>
        <div aria-live="polite">
          {mine ? (
            <>
              <p class="fb">
                <b class={mine.good ? '' : 'no'}>
                  <Label en={mine.good ? 'Yes.' : 'Not the best.'} side />
                </b>{' '}
                {rich(
                  mine.holes.length === 0
                    ? 'What is left is watertight.'
                    : `What is left can still be caught at ${list(mine.holes)}.`,
                )}
                {mine.lost !== undefined && (
                  <>
                    {' '}
                    It loses <b class="num">{mine.lost}</b> of 100.
                  </>
                )}
                {!mine.good && (
                  <>
                    {' '}
                    {rich(`Without ${list(best.away)} you lose`)} <b class="num">{best.lost}</b> of
                    100.
                  </>
                )}
              </p>
              <p class="fb">{rich(h.why)}</p>
              <p class="fb cap">
                From the same simulation as the chart above. The same hole costs a little more or
                less when the cards around it change. Pairs without a number were not played out.
              </p>
            </>
          ) : (
            <p class="fb cap">Tap two cards.</p>
          )}
        </div>
        <div class="nd-nav">
          {!shown.value ? (
            <button
              type="button"
              class="btn primary"
              disabled={picked.value.length !== 2}
              onClick={() => {
                shown.value = true
              }}
            >
              <Label en="Put them away" />
            </button>
          ) : (
            <>
              <button
                type="button"
                class="btn"
                onClick={() => {
                  shown.value = false
                  picked.value = []
                }}
              >
                <Label en="Try again" />
              </button>
              <button
                type="button"
                class="btn primary"
                onClick={() => {
                  k.value = (k.value + 1) % NULL_HANDS.length
                  shown.value = false
                  picked.value = []
                }}
              >
                <Label en={k.value + 1 < NULL_HANDS.length ? 'Next hand' : 'From the start'} />
              </button>
            </>
          )}
        </div>
      </Scope>
    )
  }
})
