/**
 * Tricks that go by one after another, at the pace of the learner, seen from their chair. Afterwards the cards are
 * turned over and the question comes. "Show again" starts from the beginning, as often as you like.
 */
import { shallowRef, type VNodeChild } from 'vue'

import { type Card, type Game, type Seat, sortHand, type Trick } from '../../engine/index.ts'
import { Both, Label } from '../../ui/both.tsx'
import { Hand } from '../../ui/cards.tsx'
import { Player, perSeat, TrickTable } from '../../ui/TrickTable.tsx'
import { gameWord, gameWordDe } from './gen/common.ts'
import { bySeat } from './gen/sim.ts'

export interface Reel {
  /** Index of the trick on the table, or null once they are turned over. */
  readonly at: number | null
  readonly watching: boolean
  forward: () => void
  again: () => void
  /** Is this the last one, before they are turned over? */
  readonly last: boolean
}

/** To be called while a component is set up, with tricks that stay the same. */
export function useReel(tricks: readonly Trick[]): Reel {
  const at = shallowRef(0)
  const n = tricks.length
  return {
    get at() {
      return at.value < n ? at.value : null
    },
    get watching() {
      return at.value < n
    },
    forward: () => {
      at.value = Math.min(n, at.value + 1)
    },
    again: () => {
      at.value = 0
    },
    get last() {
      return at.value >= n - 1
    },
  }
}

/** "spielt Herz", for you "spielst Herz" */
const gameTag = (seat: Seat, game: Game): string =>
  `${seat === 0 ? 'spielst' : 'spielt'} ${gameWordDe(game)}`

/** One trick on the table. The cards fall in the order they were played. */
export function ReelTable({
  tricks,
  reel,
  hand,
  game,
  declarer,
  extra,
}: {
  tricks: readonly Trick[]
  reel: Reel
  /** Your cards before the first trick; what you have played disappears from the hand. */
  hand: readonly Card[]
  game: Game
  declarer: Seat
  /** Shown beside the hand, e.g. the skat. */
  extra?: VNodeChild
}) {
  const upTo = reel.at === null ? tricks.length : reel.at + 1
  const gone = new Set(tricks.slice(0, upTo).flatMap((trick) => trick.cards))
  const left = sortHand(
    hand.filter((c) => !gone.has(c)),
    game,
  )
  const t = reel.at === null ? null : tricks[reel.at]!
  const plays = (seat: Seat) =>
    seat === declarer && (
      <Both
        en={`${seat === 0 ? 'play' : 'plays'} ${gameWord(game)}`}
        de={gameTag(seat, game)}
        side
      />
    )
  return (
    <div class="d-reel">
      {t ? (
        <div key={reel.at ?? 0} class={`d-fall lead-${t.leader}`}>
          <TrickTable
            cards={bySeat(t.leader, t.cards)}
            names={perSeat((seat) => (
              <Player seat={seat} tags={[plays(seat)]} />
            ))}
            leader={t.leader}
            notes={perSeat(
              (seat) =>
                t.winner === seat && <Label en={seat === 0 ? 'take it' : 'takes it'} side />,
            )}
            size="var(--reel)"
          />
        </div>
      ) : (
        <div class="d-pile">
          <Hand
            cards={tricks.map(() => null)}
            size="var(--reel)"
            label={`${tricks.length} tricks, face down`}
          />
        </div>
      )}
      <div class="d-mine">
        <p class="cap">
          {reel.at === null ? (
            <Both en="Your hand now" de="Dein Blatt jetzt" side />
          ) : (
            <Label en="Your hand" side />
          )}
        </p>
        <Hand cards={left} size="var(--mine)" label="your cards" />
      </div>
      {extra}
    </div>
  )
}
