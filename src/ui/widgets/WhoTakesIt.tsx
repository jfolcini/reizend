/** Endless "who takes the trick?" – the first skill anybody needs. */
import { shallowRef } from 'vue'

import { type Card, DECK, isJack, isTrump, leadOf, rng, winningIndex } from '../../engine/index.ts'
import { type Game, GRAND } from '../../engine/rules.ts'
import { Label, TrumpIs } from '../both.tsx'
import { PlayingCard } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { whyWins } from './explain.ts'

export interface TrickQuestion {
  game: Game
  cards: [Card, Card, Card]
}

/** Picks tricks worth asking about: jacks, ruffs, tens over kings and useless off-suit aces. */
export function trickQuestion(seed: number): TrickQuestion {
  const random = rng(seed * 7919 + 13)
  const pick = <X,>(a: readonly X[]): X => a[Math.floor(random() * a.length)]!
  for (;;) {
    const game: Game = random() < 0.12 ? GRAND : (Math.floor(random() * 4) as Game)
    const cards = [pick(DECK), pick(DECK), pick(DECK)] as [Card, Card, Card]
    if (new Set(cards).size < 3) continue
    const trumps = cards.filter((c) => isTrump(c, game)).length
    const offLead = cards.filter((c) => leadOf(c, game) !== leadOf(cards[0], game)).length
    const kind = random()
    if (kind < 0.35 && !(trumps === 1 && !isTrump(cards[0], game))) continue
    if (kind >= 0.35 && kind < 0.6 && !cards.some(isJack)) continue
    if (kind >= 0.6 && kind < 0.8 && !(trumps === 0 && offLead <= 1)) continue
    if (offLead === 2 && trumps === 0) continue
    return { game, cards }
  }
}

const SEATS = ['leads', 'second', 'last'] as const

export const WhoTakesIt = component(
  (props: { first?: number; onAnswer?: (right: boolean) => void }) => {
    const seed = shallowRef(props.first ?? 1)
    const picked = shallowRef<number | null>(null)
    const streak = shallowRef(0)
    const head = useFocusOn<HTMLParagraphElement>(
      () => seed.value,
      () => true,
      true,
    )
    return () => {
      const { onAnswer } = props
      const { game, cards } = trickQuestion(seed.value)
      const w = winningIndex(cards, game)
      const right = picked.value === w
      return glossed(
        <div class="table who">
          <p class="whohead" ref={head} tabindex={-1}>
            <strong class="chip on-card">
              <TrumpIs game={game} />
            </strong>
            {streak.value > 1 && <span class="num">{streak.value} in a row</span>}
          </p>
          <div class="trick" style={{ '--cw': 'clamp(78px, 24vw, 104px)' }}>
            {cards.map((c, i) => (
              <figure key={c}>
                <PlayingCard
                  c={c}
                  onClick={() => {
                    if (picked.value !== null) return
                    picked.value = i
                    streak.value = i === w ? streak.value + 1 : 0
                    onAnswer?.(i === w)
                  }}
                  win={picked.value !== null && i === w}
                  dim={picked.value !== null && i !== w}
                />
                <figcaption>
                  <Label en={SEATS[i]!} />
                </figcaption>
              </figure>
            ))}
          </div>
          <div class="whofoot" aria-live="polite">
            {picked.value === null ? (
              <p>
                Tap the card that takes the trick.
                <span class="whohint">
                  {game === GRAND
                    ? 'This is a Grand: the four jacks are the only trumps. Without a jack, the highest card of the suit led wins.'
                    : 'Any trump beats any other suit. Without a trump, the highest card of the suit led wins.'}
                </span>
              </p>
            ) : (
              <>
                <p>
                  <strong>
                    <Label en={right ? 'Right.' : 'No.'} side />
                  </strong>{' '}
                  {rich(whyWins(cards, game))}
                </p>
                <button
                  type="button"
                  class="btn primary"
                  onClick={() => {
                    seed.value = seed.value + 1
                    picked.value = null
                  }}
                >
                  <Label en="Next trick" />
                </button>
              </>
            )}
          </div>
        </div>,
      )
    }
  },
  ['first', 'onAnswer'],
)
