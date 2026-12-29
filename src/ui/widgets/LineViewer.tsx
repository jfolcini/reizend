/** Plays short, commented lines of one deal with all cards open, so that two ways of playing it can be compared. */
import { computed, shallowRef } from 'vue'

import { SEAT_NAME } from '../../content/labels.ts'
import {
  apply,
  type Card,
  contract,
  type Game,
  type GameState,
  NULL,
  newGame,
  parseCards,
  pointsBySide,
  type Seat,
  sortHand,
  sumPoints,
} from '../../engine/index.ts'
import { Both, Count, Label } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { Player, perSeat, TrickTable } from '../TrickTable.tsx'

export interface DealtHands {
  /** Seat 0 is you, 1 sits to your left, 2 to your right. */
  hands: readonly [string, string, string]
  skat: string
  game: Game
  declarer: Seat
}

export interface PlayedLine {
  label: string
  de: string
  /** Who leads to the first trick. */
  leader: Seat
  /** The cards in the order played. */
  play: string
  /** One comment per trick. */
  notes: readonly string[]
}

/** The position before the first card and after every trick. Throws if a card is not legal. */
export function playLine(d: DealtHands, line: Pick<PlayedLine, 'leader' | 'play'>): GameState[] {
  const hands = d.hands.map(parseCards) as [Card[], Card[], Card[]]
  const skat = parseCards(d.skat) as [Card, Card]
  const fresh = newGame(0, ((line.leader + 2) % 3) as Seat, { hands, skat })
  let g: GameState = {
    ...fresh,
    phase: 'play',
    declarer: d.declarer,
    bid: 18,
    pickedUp: true,
    contract: contract(d.game),
  }
  const states = [g]
  for (const card of parseCards(line.play)) {
    g = apply(g, { type: 'play', card })
    if (g.trick.length === 0) states.push(g)
  }
  return states
}

/** Card points of the declarer (skat included) and of the defenders. */
export function count(g: GameState): { declarer: number; defenders: number } {
  const p = pointsBySide(g)
  return { declarer: p.declarer + sumPoints(g.skat), defenders: p.defenders }
}

export const LineViewer = component(
  (props: { deal: DealtHands; lines: readonly PlayedLine[] }) => {
    const tab = shallowRef(0)
    const n = shallowRef(0)
    const states = computed(() => playLine(props.deal, props.lines[tab.value]!))
    return () => {
      const { deal, lines } = props
      const line = lines[tab.value]!
      const g = states.value[n.value]!
      const last = n.value > 0 ? g.tricks.at(-1)! : null
      const cards: [Card | null, Card | null, Card | null] = [null, null, null]
      last?.cards.forEach((c, i) => {
        cards[(last.leader + i) % 3] = c
      })
      const p = count(g)
      const mine = deal.declarer === 0 ? p.declarer : p.defenders
      const theirs = deal.declarer === 0 ? p.defenders : p.declarer
      const goal = deal.declarer === 0 ? 61 : 60
      const leader = last ? last.leader : line.leader
      const names = perSeat((s) => (
        <Player
          seat={s}
          tags={[
            deal.declarer === s && s !== 0 && 'declarer',
            leader === s && (s === 0 ? 'lead' : 'leads'),
          ]}
        />
      ))
      return glossed(
        <div class="table lv">
          <fieldset class="seg" aria-label="Choose a line">
            {lines.map((l, i) => (
              <button
                type="button"
                key={l.label}
                aria-pressed={i === tab.value}
                onClick={() => {
                  tab.value = i
                  n.value = 0
                }}
              >
                <Both en={l.label} de={l.de} />
              </button>
            ))}
          </fieldset>
          {deal.game !== NULL && (
            <div class="lv-count num">
              <p>
                <Count of="You" n={mine} side />
                <Count of="They" n={theirs} side />
              </p>
              <div class="lv-bar" aria-hidden="true">
                <span class="me" style={{ width: `${(mine / 120) * 100}%` }} />
                <span class="them" style={{ width: `${(theirs / 120) * 100}%` }} />
                <i style={{ left: `${(goal / 120) * 100}%` }} />
              </div>
            </div>
          )}
          <div class="lv-others">
            {([1, 2] as Seat[]).map((s) => (
              <Hand
                key={s}
                cards={sortHand(g.hands[s], deal.game)}
                size={44}
                align="left"
                label={`${SEAT_NAME[s]} holds`}
              />
            ))}
          </div>
          <TrickTable
            cards={cards}
            names={names}
            winner={last?.winner ?? null}
            size="clamp(56px, 16vw, 72px)"
          />
          <div class="lv-mine">
            {g.hands[0].length > 0 ? (
              <Hand
                cards={sortHand(g.hands[0], deal.game)}
                size="clamp(54px, 16vw, 68px)"
                label="Your hand"
              />
            ) : (
              <p class="cap">All cards are played.</p>
            )}
          </div>
          <p class="lv-note" aria-live="polite">
            {rich(line.notes[n.value] ?? '')}
          </p>
          <div class="lv-nav">
            <button
              type="button"
              class="btn"
              disabled={n.value === 0}
              onClick={() => {
                n.value = n.value - 1
              }}
            >
              <Label en="Back" />
            </button>
            <button
              type="button"
              class="btn primary"
              disabled={n.value === states.value.length - 1}
              onClick={() => {
                n.value = n.value + 1
              }}
            >
              <Label en="Next trick" />
            </button>
          </div>
        </div>,
      )
    }
  },
  ['deal', 'lines'],
)
