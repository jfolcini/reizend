/** Level 6: which game, and is this Null suit watertight? */
import { shallowRef } from 'vue'

import {
  type Card,
  cap,
  cardText,
  type Game,
  NULL,
  nextSeat,
  SUIT_NAME,
  SUIT_NAME_DE,
  type Suit,
  signed,
  sortHand,
  suitOf,
} from '../../../engine/index.ts'
import { Both } from '../../../ui/both.tsx'
import { component } from '../../../ui/component.ts'
import type { Outcome } from '../climb.ts'
import { Choices, Frame } from '../frame.tsx'
import { gameWord, playedAs, playedAsDe } from '../gen/common.ts'
import {
  attack,
  type GameQuestion,
  gameQuestion,
  type Prospect,
  type WaterQuestion,
  waterQuestion,
  waterSaying,
  whyWater,
} from '../gen/grand.ts'
import { Bill, CardRows, CardTag, GameChoices } from '../parts.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'

interface Props<Q, J = null> {
  run: Run<Q, J>
  q: Q
}

const pct = (x: number): string => `${Math.round(100 * x)}%`

// ----------------------------------------------------------------------------------------- which game is it

const GAME: Spec<GameQuestion, null> = {
  id: 'grand-or-suit',
  steps: ['one stands out', 'two come close'],
  make: gameQuestion,
}

export const WhichGame = component(
  (p: DrillProps) => {
    const run = useRun(GAME, p)
    return () => <Which key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

/** Close enough to the best game to count as right: a point or two a deal is within the noise. */
export function gameOutcome(chosen: Game, all: readonly Prospect[]): Outcome {
  const best = all[0]!
  const mine = all.find((x) => x.game === chosen)
  if (!mine) return 'wrong'
  const lost = best.brings - mine.brings
  if (lost <= 1.5) return 'right'
  return lost <= 5 && mine.brings > 0 ? 'close' : 'wrong'
}

const gameIn = (all: readonly Prospect[], g: Game | null): number =>
  all.findIndex((x) => x.game === g)

/** Two chances that are the same for all practical purposes. */
const SAME = 0.03

export function whyGame(chosen: Game, all: readonly Prospect[]): string {
  const best = all[0]!
  const other = chosen === best.game ? all[1]! : all.find((x) => x.game === chosen)!
  const [a, b] = [playedAs(best), playedAs(other)]
  const pays = `${best.value} instead of ${other.value}`
  if (Math.abs(best.win - other.win) < SAME && best.value > other.value)
    return `As ${b} the hand wins about as often, but ${a} pays ${pays}.`
  if (best.win >= other.win && best.value >= other.value)
    return `As ${a} the hand wins ${pct(best.win)}, as ${b} only ${pct(other.win)}, and it pays ${pays}.`
  if (best.win >= other.win)
    return `As ${b} it would pay ${other.value} instead of ${best.value}, but it wins only ${pct(other.win)}, and a lost game costs double.`
  if (best.value < other.value)
    return `As ${b} the hand wins a little more often, ${pct(other.win)} against ${pct(best.win)}. But neither pays in the long run, and the dearer game loses more.`
  return `As ${b} the hand is safer, ${pct(other.win)} against ${pct(best.win)}. But ${a} pays ${pays}, and in the long run that is more.`
}

const Which = component(
  (props: Props<GameQuestion>) => {
    const chosen = shallowRef<Game | null>(null)
    return () => {
      const { run, q } = props
      const { games: all } = q
      const choose = (g: Game): void => {
        chosen.value = g
        run.answer(gameOutcome(g, all))
      }
      const forehand = nextSeat(q.view.dealer) === 0
      // The four best, and in any case the one that was chosen.
      const shown = all.filter(
        (x, i) => i < 3 || x.game === chosen.value || (i === 3 && gameIn(all, chosen.value) < 4),
      )
      return (
        <Frame
          run={run}
          task={
            <>
              Which game does this hand want to be?
              <small>
                {forehand ? 'You are forehand and would lead.' : 'Somebody else would lead.'} You
                will still pick up the skat.
              </small>
            </>
          }
          panel={<GameChoices onPick={choose} />}
          feedback={
            chosen.value !== null
              ? {
                  answer: gameWord(run.outcome === 'right' ? chosen.value : all[0]!.game),
                  why: whyGame(chosen.value, all),
                  say: all[0]!.game === NULL ? 'null-ist-gut' : null,
                }
              : null
          }
        >
          <CardRows cards={q.hand} />
          {chosen.value !== null && (
            <Bill
              title={<Both en="Points per deal in the long run" de="Punkte pro Spiel auf Dauer" />}
              rows={shown.map((x) => ({
                key: String(x.game),
                text: (
                  <>
                    <Both en={cap(playedAs(x))} de={playedAsDe(x)} side />{' '}
                    <small>
                      {x.value}, wins {pct(x.win)}
                    </small>
                  </>
                ),
                value: signed(x.brings),
              }))}
            />
          )}
        </Frame>
      )
    }
  },
  ['run', 'q'],
)

// ---------------------------------------------------------------------------------------------- watertight

const WATER: Spec<WaterQuestion, null> = {
  id: 'watertight',
  steps: ['two or three cards', 'three to five cards', 'a whole hand'],
  make: waterQuestion,
}

export const IsItWatertight = component(
  (p: DrillProps) => {
    const run = useRun(WATER, p)
    return () => <Water key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

/** Their leads on top, your answers below. The last pair shows where it breaks. */
function Attack({ suit }: { suit: readonly Card[] }) {
  const line = attack(suit)
  return (
    <table class="d-attack">
      <tbody>
        <tr>
          <th scope="row">
            <Both en="They lead" de="Die anderen spielen aus" />
          </th>
          {line.map((d) => (
            <td key={d.led}>
              <CardTag c={d.led} />
            </td>
          ))}
        </tr>
        <tr>
          <th scope="row">
            <Both en="You play" de="Du spielst" />
          </th>
          {line.map((d) => (
            <td key={d.led}>
              <CardTag c={d.mine} class={d.under ? '' : 'over'} />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}

/** One suit of the hand: a button to say that it leaks, and afterwards what became of it. */
const OneSuit = component(
  (props: {
    suit: Suit
    cards: readonly Card[]
    /** Null before the answer. */
    said: 'leak' | 'not' | 'rest' | null
    onPick: () => void
  }) =>
    () => {
      const { suit, cards, said, onPick } = props
      if (cards.length === 0)
        return (
          <p class="none">
            <Both en={`no ${SUIT_NAME[suit]}`} de={`kein ${SUIT_NAME_DE[suit]}`} side />
          </p>
        )
      const inside = <CardRows cards={cards} cols={cards.length} label={SUIT_NAME[suit]!} />
      const n = { '--n': cards.length }
      if (said !== null)
        return (
          <div class={said} style={n}>
            {inside}
          </div>
        )
      return (
        <button
          type="button"
          style={n}
          aria-label={`${SUIT_NAME[suit]}: ${cards.map((c) => cardText(c)).join(' ')}`}
          onClick={onPick}
        >
          {inside}
        </button>
      )
    },
  ['suit', 'cards', 'said', 'onPick'],
)

const Water = component(
  (props: Props<WaterQuestion>) => {
    const chosen = shallowRef<Suit | null>(null)
    return () => {
      const { run, q } = props
      const done = run.outcome !== null
      const whole = q.suits.length > 1
      const inSuit = (s: Suit): Card[] => q.hand.filter((c) => suitOf(c) === s)
      const answer = (s: Suit | null): void => {
        chosen.value = s
        run.answer(s === q.leak ? 'right' : 'wrong')
      }
      // The suit to explain: the one that leaks, or the one that was suspected without reason.
      const shown = q.leak ?? chosen.value ?? q.suits[0]!
      const text =
        whole && q.leak !== null && chosen.value !== null && chosen.value !== q.leak
          ? `${cap(SUIT_NAME[chosen.value]!)} hold: ${inSuit(chosen.value)
              .map((c) => cardText(c))
              .join(' ')}. ${whyWater(inSuit(q.leak))}`
          : whole && q.leak === null && chosen.value === null
            ? 'In every suit you can go under: seven, at most nine, at most jack, at most king, counted from below.'
            : whyWater(inSuit(shown))
      return (
        <Frame
          run={run}
          task={
            whole ? (
              <>
                You play Null. Which suit leaks?
                <small>Tap the suit in which they can force a trick on you.</small>
              </>
            ) : (
              <>
                You play Null. Is this suit watertight?
                <small>Whatever they lead and however the rest lies.</small>
              </>
            )
          }
          panel={
            whole ? (
              <button type="button" class="btn d-go" onClick={() => answer(null)}>
                <Both en="None, the hand is watertight" de="Keine, das Blatt ist sicher" />
              </button>
            ) : (
              <Choices
                cols={2}
                items={[
                  { key: 'yes', label: <Both en="Watertight" de="Sicher" /> },
                  { key: 'no', label: <Both en="It leaks" de="Nicht sicher" /> },
                ]}
                onPick={(i) => answer(i === 0 ? null : q.suits[0]!)}
              />
            )
          }
          feedback={
            done
              ? {
                  says:
                    q.leak === null
                      ? `${whole ? 'the hand' : 'it'} is watertight`
                      : whole
                        ? `${SUIT_NAME[q.leak]} leak`
                        : 'it leaks',
                  why: text,
                  say: waterSaying(inSuit(shown)),
                }
              : null
          }
        >
          {whole ? (
            <div class="d-clusters">
              {([3, 2, 1, 0] as Suit[]).map((s) => (
                <OneSuit
                  key={s}
                  suit={s}
                  cards={sortHand(inSuit(s), NULL)}
                  said={done ? (s === q.leak ? 'leak' : s === chosen.value ? 'not' : 'rest') : null}
                  onPick={() => answer(s)}
                />
              ))}
            </div>
          ) : (
            <CardRows cards={q.hand} cols={q.hand.length} label="your cards in this suit" />
          )}
          {done && (!whole || q.leak !== null || chosen.value !== null) && (
            <Attack suit={inSuit(shown)} />
          )}
        </Frame>
      )
    }
  },
  ['run', 'q'],
)
