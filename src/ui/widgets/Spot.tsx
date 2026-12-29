/**
 * Positions from the middle of a deal: "what would you play?" with the trick on the table, and "both ways", where the
 * same open cards are played out along two or three lines.
 */
import { shallowRef, type VNodeChild } from 'vue'

import type { Spot } from '../../content/games/kreuz.ts'
import { type LabelText, SEAT_NAME } from '../../content/labels.ts'
import {
  type Card,
  cardsCode,
  cardText,
  type Game,
  legalCards,
  parseCards,
  type Seat,
  sortHand,
  trickPoints,
  winningIndex,
} from '../../engine/index.ts'
import { Both, Count, Label, TrumpIs } from '../both.tsx'
import { Hand, PlayingCard } from '../cards.tsx'
import { component, type Slotted } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { PickCard, type PickCardProps } from '../PickCard.tsx'
import { rich } from '../rich.tsx'
import { Player, perSeat, roleOf, TrickTable } from '../TrickTable.tsx'

export const spotGame = (s: Pick<Spot, 'game'>): Game => 'DHSCG'.indexOf(s.game) as Game

interface LineTrick {
  leader: Seat
  cards: Card[]
  winner: Seat
  points: number
}
export interface LineResult {
  tricks: LineTrick[]
  /** Points at the end of the line, skat included for the declarer. */
  declarer: number
  defenders: number
}

/** Plays a line from a position. Throws if a card is not legal, so the tests can trust the text beside it. */
export function playLine(s: Spot, line: string): LineResult {
  const game = spotGame(s)
  const hands = s.hands.map(parseCards) as [Card[], Card[], Card[]]
  let table = parseCards(s.trick)
  let leader = s.leader
  const inPlay = trickPoints([...hands.flat(), ...table])
  let declarer = s.declarerHas
  let defenders = 120 - declarer - inPlay
  const tricks: LineTrick[] = []
  for (const c of parseCards(line)) {
    const seat = ((leader + table.length) % 3) as Seat
    if (!legalCards(hands[seat], table, game).includes(c) || !hands[seat].includes(c))
      throw new Error(`${cardText(c)} is not legal for ${SEAT_NAME[seat]}`)
    hands[seat] = hands[seat].filter((x) => x !== c)
    table = [...table, c]
    if (table.length === 3) {
      const winner = ((leader + winningIndex(table, game)) % 3) as Seat
      const points = trickPoints(table)
      tricks.push({ leader, cards: table, winner, points })
      if (winner === s.declarer) declarer += points
      else defenders += points
      leader = winner
      table = []
    }
  }
  return { tricks, declarer, defenders }
}

export const TrumpChip = ({ game }: { game: Game }) => (
  <strong class="chip on-card">
    <TrumpIs game={game} />
  </strong>
)

export interface SpotPickProps extends Pick<PickCardProps, 'answers' | 'otherwise'> {
  spot: Spot
  /** Numbers above the table: "You 29", "Trumps out 0" … */
  facts?: readonly (readonly [LabelText, number])[]
}

/** PickCard with the table in view: trump, score, the cards already lying there and your hand. */
export function SpotPick(
  { spot, facts = [], answers, otherwise }: SpotPickProps,
  { slots }: Slotted,
) {
  const game = spotGame(spot)
  const trick = parseCards(spot.trick)
  const cards: [Card | null, Card | null, Card | null] = [null, null, null]
  trick.forEach((c, i) => {
    cards[(spot.leader + i) % 3] = c
  })
  return glossed(
    <div class="spot">
      <PickCard
        prompt={
          <>
            <div class="table spot-table">
              <p class="gs-info num">
                <TrumpChip game={game} />
                <span class="spot-facts">
                  {facts.map(([of, n]) => (
                    <Count key={of} of={of} n={n} />
                  ))}
                </span>
              </p>
              {trick.length > 0 && (
                <TrickTable
                  cards={cards}
                  names={perSeat((s) => (
                    <Player seat={s} tags={[roleOf(s, spot.declarer)]} />
                  ))}
                  leader={spot.leader}
                  size="clamp(58px, 16vw, 72px)"
                />
              )}
            </div>
            <div class="spot-q">{slots.default?.()}</div>
          </>
        }
        hand={cardsCode(sortHand(parseCards(spot.hands[0]), game))}
        answers={answers}
        otherwise={otherwise}
      />
    </div>,
  )
}

export interface BothWaysProps {
  spot: Spot
  title: VNodeChild
  lines: readonly { label: string; de: string; cards: string; text: string }[]
}

/** All cards open. Choose a line and see every trick and the final count. */
export const BothWays = component(
  (props: BothWaysProps) => {
    const k = shallowRef<number | null>(null)
    return () => {
      const { spot, title, lines } = props
      const game = spotGame(spot)
      const line = k.value === null ? null : lines[k.value]!
      const r = line ? playLine(spot, line.cards) : null
      const mine = spot.declarer === 0
      const table = parseCards(spot.trick)
      return glossed(
        <div class="table both">
          <p class="gs-info num">
            <TrumpChip game={game} />
            <Count of={mine ? 'You' : 'Declarer'} n={spot.declarerHas} />
          </p>
          <p class="both-title">{title}</p>
          <div class="both-hands">
            {([1, 2, 0] as Seat[]).map((s) => (
              <div key={s} class={`both-h${s}`}>
                <p class="cap">
                  <Player
                    seat={s}
                    tags={[
                      roleOf(s, spot.declarer),
                      spot.leader === s && table.length === 0 && (s === 0 ? 'lead' : 'leads'),
                    ]}
                  />
                </p>
                <Hand
                  cards={sortHand(parseCards(spot.hands[s]), game)}
                  size={s === 0 ? 58 : 46}
                  align="left"
                  label={`${SEAT_NAME[s]}: cards`}
                />
              </div>
            ))}
          </div>
          <div class="seg" role="group" aria-label="Choose a line">
            {lines.map((l, i) => (
              <button
                type="button"
                key={l.label}
                aria-pressed={k.value === i}
                onClick={() => {
                  k.value = i
                }}
              >
                <Both en={rich(l.label)} de={l.de} />
              </button>
            ))}
          </div>
          <div class="both-out" aria-live="polite">
            {line && r ? (
              <>
                <ol class="both-tricks num">
                  {r.tricks.map((t) => (
                    <li key={cardsCode(t.cards)}>
                      {t.cards.map((c, i) => {
                        const seat = ((t.leader + i) % 3) as Seat
                        return (
                          <span key={c} class="both-card">
                            <PlayingCard c={c} win={seat === t.winner} dim={seat !== t.winner} />
                            <small>
                              <Label en={SEAT_NAME[seat]} />
                            </small>
                          </span>
                        )
                      })}
                      <span
                        class={`both-pts${(t.winner === spot.declarer) === mine ? ' ours' : ''}`}
                      >
                        <b>{t.points}</b>{' '}
                        {t.winner === spot.declarer
                          ? mine
                            ? 'to you'
                            : 'to him'
                          : mine
                            ? 'to them'
                            : 'to you two'}
                      </span>
                    </li>
                  ))}
                </ol>
                <p>
                  <strong>
                    {mine
                      ? `You ${r.declarer}, they ${r.defenders}.`
                      : `You two ${r.defenders}, declarer ${r.declarer}.`}
                  </strong>{' '}
                  {rich(line.text)}
                </p>
              </>
            ) : (
              <p>Choose first, then look.</p>
            )}
          </div>
        </div>,
      )
    }
  },
  ['spot', 'title', 'lines'],
)
