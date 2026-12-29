/** Is this a game? Decide first, then watch the club count being made on the cards themselves. */
import { shallowRef } from 'vue'

import {
  type Card,
  type Game,
  isJack,
  isTrump,
  parseCards,
  R9,
  R10,
  RA,
  RJ,
  RK,
  RQ,
  rankOf,
  SUIT_NAME,
  type Suit,
  sortHand,
  suitOf,
} from '../../engine/index.ts'
import { Label, Nth } from '../both.tsx'
import { Hand, SuitIcon } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'

/** 8.5 -> "8½" */
export const half = (n: number): string =>
  `${Math.floor(n) || (n % 1 ? '' : '0')}${n % 1 ? '½' : ''}`

export interface CountStep {
  text: string
  points: number
  cards: Card[]
}

/** What a card adds to one line of the count. */
type Share = readonly [card: Card, points: number]
const oneEach = (cards: readonly Card[]): Share[] => cards.map((c) => [c, 1])

/** Going down from ♣J, every jack the others hold costs you one of yours to force it out. */
function sureJacks(hand: readonly Card[]): Card[] {
  let debt = 0
  return [3, 2, 1, 0]
    .map((s) => s * 8 + RJ)
    .filter((jack) => {
      if (!hand.includes(jack)) debt++
      else if (debt > 0) debt--
      else return true
      return false
    })
}

/**
 * An ace is worth one, and so is the ten beside it; without the ace a ten is worth half. A king is worth half beside the
 * ten, and without ace and ten if the queen and a small card stand guard.
 */
function sideStrength(hand: readonly Card[], suit: Suit): Share[] {
  const ranks = hand.filter((c) => suitOf(c) === suit && !isJack(c)).map(rankOf)
  const [ace, ten] = [ranks.includes(RA), ranks.includes(R10)]
  const guarded = ranks.includes(RQ) && ranks.some((r) => r <= R9)
  const king: Share[] =
    ranks.includes(RK) && (ten || (!ace && guarded)) ? [[suit * 8 + RK, 0.5]] : []
  return [
    ...(ace ? [[suit * 8 + RA, 1] as const] : []),
    ...(ten ? [[suit * 8 + R10, ace ? 1 : 0.5] as const] : []),
    ...king,
  ]
}

/**
 * The club count, line by line with the cards behind it, and what every single card is worth. The total is the one
 * of `countSuitGame`; a test compares the two on thousands of hands.
 */
export function countOnCards(
  hand: readonly Card[],
  game: Game,
  forehand: boolean,
): { steps: CountStep[]; perCard: Map<Card, number>; total: number } {
  const trumps = hand.filter((c) => isTrump(c, game))
  const high = trumps.filter((c) => !isJack(c) && (rankOf(c) === RA || rankOf(c) === R10))
  const jacks = sureJacks(hand)
  const side = ([0, 1, 2, 3] as const)
    .filter((s) => s !== game)
    .flatMap((s) => sideStrength(hand, s))
  const lines: readonly { text: string; shares: readonly Share[] }[] = [
    {
      text: trumps.length === 1 ? '1 trump' : `${trumps.length} trumps, one each`,
      shares: oneEach(trumps),
    },
    {
      text:
        high.length === 2
          ? 'Ace and ten of trumps count double'
          : `The ${high.some((c) => rankOf(c) === RA) ? 'ace' : 'ten'} of trumps counts double`,
      shares: oneEach(high),
    },
    {
      text: `${jacks.length} jack trick${jacks.length > 1 ? 's' : ''} nobody can take from you`,
      shares: oneEach(jacks),
    },
    { text: 'Strength outside the trump suit', shares: side },
  ]

  const perCard = new Map<Card, number>()
  for (const [c, points] of lines.flatMap(({ shares }) => shares))
    perCard.set(c, (perCard.get(c) ?? 0) + points)
  const steps: CountStep[] = lines
    .filter(({ shares }, i) => i === 0 || shares.length > 0)
    .map(({ text, shares }) => ({
      text,
      points: shares.reduce((sum, [, points]) => sum + points, 0),
      cards: shares.map(([c]) => c),
    }))
  if (forehand) steps.push({ text: 'You are forehand and lead', points: 0.5, cards: [] })
  return { steps, perCard, total: steps.reduce((sum, { points }) => sum + points, 0) }
}

/** A hand with the worth of every card written under it. */
export function CountedHand({
  hand,
  game,
  forehand,
  only,
  size = 'clamp(58px, 17vw, 84px)',
  show = true,
}: {
  hand: readonly Card[]
  game: Game
  forehand: boolean
  /** Light up just these cards. */
  only?: readonly Card[] | undefined
  size?: string
  show?: boolean
}) {
  const cards = sortHand(hand, game)
  const { perCard } = countOnCards(hand, game, forehand)
  return glossed(
    <div>
      <Hand
        cards={cards}
        size={size}
        align="left"
        dim={only ? cards.filter((c) => !only.includes(c)) : []}
      />
      <div
        class={`hand flat left tags num${show ? '' : ' hidden'}`}
        style={{ '--n': cards.length, '--cw': size }}
        aria-hidden="true"
      >
        {cards.map((c) => {
          const p = perCard.get(c) ?? 0
          return (
            <span key={c} class={p === 0 ? 'zero' : ''}>
              {p === 0 ? '·' : half(p)}
            </span>
          )
        })}
      </div>
    </div>,
  )
}

/** Where a total lies between "pass" and "think about a hand game". */
const CountScale = ({ total }: { total: number }) => {
  const at = (x: number): string => `${(Math.min(12, Math.max(3, x)) - 3) * (100 / 9)}%`
  return (
    <div class="scale num" role="img" aria-label={`The count is ${half(total)}; the mark is at 8½`}>
      <span class="scale-zone pass" style={{ left: 0, right: `calc(100% - ${at(7.5)})` }}>
        pass
      </span>
      <span class="scale-zone maybe" style={{ left: at(7.5), right: `calc(100% - ${at(8.5)})` }} />
      <span class="scale-zone play" style={{ left: at(8.5), right: 0 }}>
        play
      </span>
      <span class="scale-mark" style={{ left: at(8.5) }}>
        8½
      </span>
      <span class="scale-at" style={{ left: at(total) }}>
        {half(total)}
      </span>
    </div>
  )
}

export interface JudgeHand {
  cards: string
  game: Suit
  forehand: boolean
  /** Would a club player bid it? */
  play: boolean
  /** Said after the decision, in the tiny markup. */
  verdict: string
}

export const HandJudge = component(
  (props: { hands: readonly JudgeHand[] }) => {
    const i = shallowRef(0)
    const said = shallowRef<boolean | null>(null)
    const line = shallowRef<number | null>(null)
    const head = useFocusOn<HTMLParagraphElement>(
      () => i.value,
      () => true,
      true,
    )
    const isDone = (): boolean => said.value !== null
    const onward = useFocusOn<HTMLButtonElement>(() => `${i.value}/${isDone()}`, isDone)
    return () => {
      const { hands } = props
      const h = hands[i.value]!
      const cards = parseCards(h.cards)
      const { steps, total } = countOnCards(cards, h.game, h.forehand)
      const done = isDone()
      return glossed(
        <div class="table judge">
          <p class="judge-head" ref={head} tabindex={-1}>
            <span>{h.forehand ? 'You are forehand.' : 'You are not on lead.'}</span>
            <span class="num">
              <Nth what="Hand" n={i.value + 1} of={hands.length} />
            </span>
          </p>
          <CountedHand
            hand={cards}
            game={h.game}
            forehand={h.forehand}
            show={done}
            only={done && line.value !== null ? steps[line.value]?.cards : undefined}
          />
          {!done ? (
            <div class="judge-ask">
              <p>
                <strong>Would you play this alone?</strong> You have seen nothing but these ten
                cards.
              </p>
              <div class="judge-say">
                <button
                  type="button"
                  class="btn primary"
                  onClick={() => {
                    said.value = true
                  }}
                >
                  <Label en="Play" />
                </button>
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    said.value = false
                  }}
                >
                  <Label en="Pass" />
                </button>
              </div>
            </div>
          ) : (
            <div class="judge-count" aria-live="polite">
              <p class="cap">
                The small numbers are the count that this page teaches, here for{' '}
                <SuitIcon suit={h.game} plain /> {SUIT_NAME[h.game]}. Tap a line to see its cards.
              </p>
              <ul>
                {steps.map((s, k) => (
                  <li key={s.text}>
                    <button
                      type="button"
                      aria-pressed={line.value === k}
                      disabled={s.cards.length === 0}
                      onClick={() => {
                        line.value = line.value === k ? null : k
                      }}
                    >
                      <span>{s.text}</span>
                      <b class="num">{half(s.points)}</b>
                    </button>
                  </li>
                ))}
              </ul>
              <CountScale total={total} />
              <p>
                <strong>
                  {said.value === h.play ? 'Same here.' : h.play ? 'Too careful.' : 'Better not.'}
                </strong>{' '}
                {rich(h.verdict)}
              </p>
              <button
                type="button"
                class="btn primary"
                ref={onward}
                onClick={() => {
                  i.value = (i.value + 1) % hands.length
                  said.value = null
                  line.value = null
                }}
              >
                <Label en={i.value + 1 < hands.length ? 'Next hand' : 'From the start'} />
              </button>
            </div>
          )}
        </div>,
      )
    }
  },
  ['hands'],
)
