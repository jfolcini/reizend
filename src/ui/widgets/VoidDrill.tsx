/** One tick per player and suit: watch a few tricks from a defender's chair, then tick who is out of what. */
import { computed, shallowRef } from 'vue'

import { SEAT_NAME } from '../../content/labels.ts'
import { parseActions, startOf } from '../../content/walkthrough.ts'
import {
  apply,
  type Card,
  type GameState,
  isVoid,
  knowledge,
  type Lead,
  leadOf,
  type Seat,
  SUIT_NAME,
  type Suit,
  sortHand,
  TRUMP,
  type Trick,
  viewOf,
} from '../../engine/index.ts'
import { Both, Label, Nth, SuitName } from '../both.tsx'
import { CardRef, Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { useFocusOn } from '../focus.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { Player, perSeat, Role, roleOf, TrickTable } from '../TrickTable.tsx'
import { TrumpChip } from './Spot.tsx'

export interface VoidRound {
  dealer: Seat
  hands: [string, string, string]
  skat: string
  /** Auction, announcement and the first tricks, in the action format of annotated games. */
  play: string
  /** What the picture tells you, said after the check. */
  text: string
}

export function voidState(r: VoidRound): GameState {
  let g = startOf(r)
  for (const a of parseActions(r.play)) g = apply(g, a)
  return g
}

export interface Proof {
  seat: Seat
  lead: Lead
  /** The trick in which it showed (counting from 1) and the card played instead. */
  trick: number
  card: Card
}

/** Every "did not follow" of the other two players. */
export function proofs(g: GameState): Proof[] {
  const game = g.contract!.game
  const out: Proof[] = []
  g.tricks.forEach((t: Trick, n) => {
    const lead = leadOf(t.cards[0]!, game)
    t.cards.forEach((card, i) => {
      const seat = ((t.leader + i) % 3) as Seat
      if (
        seat !== 0 &&
        leadOf(card, game) !== lead &&
        !out.some((p) => p.seat === seat && p.lead === lead)
      )
        out.push({ seat, lead, trick: n + 1, card })
    })
  })
  return out
}

/** Rows of the grid: the three side suits and trump. */
const rowsOf = (g: GameState): Lead[] =>
  ([3, 2, 1, 0] as Lead[]).filter((s) => s !== g.contract!.game).concat(TRUMP)

const key = (seat: Seat, lead: Lead): string => `${seat}-${lead}`

export const VoidDrill = component(
  (props: { rounds: readonly VoidRound[] }) => {
    const k = shallowRef(0)
    const i = shallowRef(0)
    const ticked = shallowRef<string[]>([])
    const done = shallowRef(false)
    const g = computed(() => voidState(props.rounds[k.value]!))
    const asks = computed(() => i.value >= g.value.tricks.length)
    const head = useFocusOn<HTMLParagraphElement>(
      () => k.value,
      () => true,
      true,
    )
    const ask = useFocusOn<HTMLParagraphElement>(
      () => `${k.value}/${asks.value}`,
      () => asks.value,
    )
    const onward = useFocusOn<HTMLButtonElement>(
      () => done.value,
      () => done.value,
    )
    return () => {
      const { rounds } = props
      const round = rounds[k.value]!
      const game = g.value.contract!.game
      const n = g.value.tricks.length
      const asking = asks.value
      const trick = asking ? null : g.value.tricks[i.value]!
      const known = knowledge(viewOf(g.value, 0))
      const found = proofs(g.value)
      const cards: [Card | null, Card | null, Card | null] = [null, null, null]
      trick?.cards.forEach((c, j) => {
        cards[(trick.leader + j) % 3] = c
      })
      const gone = new Set(g.value.tricks.slice(0, i.value + 1).flatMap((t) => t.cards))
      const start = [
        ...g.value.hands[0],
        ...g.value.tricks.map((t) => t.cards[(3 - t.leader) % 3]!),
      ]
      const rows = rowsOf(g.value)
      const cells = rows.flatMap((lead) => ([1, 2] as Seat[]).map((seat) => ({ seat, lead })))
      const right = cells.every(
        (c) => ticked.value.includes(key(c.seat, c.lead)) === isVoid(known, c.seat, c.lead),
      )
      const next = (): void => {
        k.value = (k.value + 1) % rounds.length
        i.value = 0
        ticked.value = []
        done.value = false
      }
      return glossed(
        <div class="table void">
          <p class="gs-info num" ref={head} tabindex={-1}>
            <TrumpChip game={game} />
            <Nth what="Round" n={k.value + 1} of={rounds.length} side />
          </p>
          {trick && <p>Watch four tricks and remember who runs out of what. You cannot go back.</p>}
          <div>
            <p class="cap">
              <Label en="Your hand" side />
            </p>
            <Hand
              cards={sortHand(
                start.filter((c) => !gone.has(c)),
                game,
              )}
              size={52}
              align="left"
            />
          </div>
          {trick ? (
            <>
              <TrickTable
                cards={cards}
                names={perSeat((s) => (
                  <Player seat={s} tags={[s !== 0 && roleOf(s, g.value.declarer)]} />
                ))}
                leader={trick.leader}
                winner={trick.winner}
                size="clamp(60px, 17vw, 78px)"
              />
              <div class="count-nav" aria-live="polite">
                <p class="num">
                  <Nth what="Trick" n={i.value + 1} of={n} />
                </p>
                <button
                  type="button"
                  class="btn primary"
                  onClick={() => {
                    i.value = i.value + 1
                  }}
                >
                  {i.value + 1 < n ? (
                    <Label en="Next trick" />
                  ) : (
                    <Both en="Turn it over" de="Umdrehen" />
                  )}
                </button>
              </div>
            </>
          ) : (
            <div class="void-ask">
              <p ref={ask} tabindex={-1}>
                <strong>Who has nothing left of what? Tick the boxes.</strong>
              </p>
              <table class="void-grid">
                <thead>
                  <tr>
                    <td />
                    {([1, 2] as Seat[]).map((s) => (
                      <th key={s} scope="col">
                        <Label en={SEAT_NAME[s]} />
                        <Role seat={s} declarer={g.value.declarer} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((lead) => (
                    <tr key={lead}>
                      <th scope="row">
                        {lead === TRUMP ? (
                          <Both en="trump" de="Trumpf" />
                        ) : (
                          <SuitName suit={lead as Suit} plain />
                        )}
                      </th>
                      {([1, 2] as Seat[]).map((seat) => {
                        const id = key(seat, lead)
                        const on = ticked.value.includes(id)
                        const out = isVoid(known, seat, lead)
                        return (
                          <td key={seat}>
                            <button
                              type="button"
                              aria-pressed={on}
                              aria-label={`${SEAT_NAME[seat]} has no ${lead === TRUMP ? 'trumps' : SUIT_NAME[lead]}`}
                              disabled={done.value}
                              class={done.value ? (out ? 'is' : on ? 'no' : '') : ''}
                              onClick={() => {
                                ticked.value = on
                                  ? ticked.value.filter((x) => x !== id)
                                  : [...ticked.value, id]
                              }}
                            >
                              {on || (done.value && out) ? 'none' : ''}
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div aria-live="polite">
                {done.value ? (
                  <>
                    <p>
                      <strong>
                        <Label en={right ? 'Right.' : 'Not quite.'} side />
                      </strong>
                    </p>
                    <ul>
                      {found.map((p) => (
                        <li key={key(p.seat, p.lead)}>
                          {SEAT_NAME[p.seat]} has no{' '}
                          {p.lead === TRUMP ? 'trumps' : SUIT_NAME[p.lead]}: he played{' '}
                          <CardRef c={p.card} /> in trick {p.trick}.
                        </li>
                      ))}
                    </ul>
                    <p>{rich(round.text)}</p>
                    <button type="button" class="btn primary" ref={onward} onClick={next}>
                      <Label en={k.value + 1 < rounds.length ? 'Next round' : 'From the start'} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    class="btn primary"
                    disabled={ticked.value.length === 0}
                    onClick={() => {
                      done.value = true
                    }}
                  >
                    <Label en="Check" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>,
      )
    }
  },
  ['rounds'],
)
