/** Level 8: which card to throw away in a Ramsch, and Kontra or not. */
import { shallowRef } from 'vue'

import { explainKontra } from '../../../coach/index.ts'
import { SEAT_NAME } from '../../../content/labels.ts'
import {
  forehand,
  nextSeat,
  RAMSCH,
  SUIT_NAME,
  seatTally,
  sumPoints,
} from '../../../engine/index.ts'
import { Both, Count, Label } from '../../../ui/both.tsx'
import { SuitIcon } from '../../../ui/cards.tsx'
import { component } from '../../../ui/component.ts'
import { rich } from '../../../ui/rich.tsx'
import { Choices, Frame } from '../frame.tsx'
import { gameWord, gameWordDe } from '../gen/common.ts'
import {
  doubling,
  type KontraQuestion,
  kontraQuestion,
  stillOut,
  type ThrowQuestion,
} from '../gen/ramsch.ts'
import { ChoiceHand, cardFeedback, type Scale, useCardChoice } from '../one-card.tsx'
import { CardRows, CardTag, GameChip, OnTable } from '../parts.tsx'
import { opinionInRamsch, throwQuestion } from '../ramsch.ts'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'

interface Props<Q> {
  run: Run<Q>
  q: Q
}

// ------------------------------------------------------------------------------------ which card is the danger

const THROW: Spec<ThrowQuestion, null> = {
  id: 'which-card-is-the-danger',
  steps: ['one full to find', 'several to choose from', 'the trick is not decided'],
  make: throwQuestion,
}

/** In a Ramsch nobody wins, so the numbers count how often you are the one who pays. */
const PAYS: Scale = {
  sign: '+',
  legend: {
    en: 'So much more often you pay than with the best card, in 100 deals',
    de: 'So viel öfter zahlst du als mit der besten Karte, auf 100 Spiele',
  },
}

export const WhichCardIsTheDanger = component(
  (p: DrillProps) => {
    const run = useRun(THROW, p)
    return () => <Throw key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const Throw = component(
  (props: Props<ThrowQuestion>) => {
    const choice = useCardChoice(props.run, props.q.view, props.q.legal, (c) =>
      opinionInRamsch(props.q, c),
    )
    return () => {
      const { run, q } = props
      const { view } = q
      const last = view.trick.length === 2
      const { points } = seatTally(view.tricks)
      const pot = sumPoints(view.trick)
      return (
        <Frame
          run={run}
          task="A Ramsch, and you cannot follow suit. What do you throw?"
          panel={
            <p class="d-hint">
              {last
                ? 'The trick belongs to somebody else. Which card would hurt you most later?'
                : `${SEAT_NAME[nextSeat(0)]} still plays after you. Which card would hurt you most later?`}
            </p>
          }
          feedback={cardFeedback(choice)}
        >
          <p class="d-info d-ramsch num">
            <GameChip game={RAMSCH} />
            <span>
              Trick {view.tricks.length + 1}, {pot === 0 ? 'nothing' : pot} in it.
            </span>
            {SEAT_NAME.map((name, s) => (
              <Count key={name} of={name} n={points[s]!} side />
            ))}
          </p>
          <OnTable cards={view.trick} leader={view.leader} />
          <table class="d-out num">
            <caption>
              <Both en="Still out in your suits" de="Noch draußen in deinen Farben" side />
            </caption>
            <tbody>
              {stillOut(view).map(({ suit, cards }) => (
                <tr key={suit}>
                  <th scope="row">
                    <SuitIcon suit={suit} />
                    <span class="vh">{SUIT_NAME[suit]}</span>
                  </th>
                  <td>
                    {cards.length > 0 ? (
                      cards.map((c) => <CardTag key={c} c={c} />)
                    ) : (
                      <Both en="none" de="keine" side />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ChoiceHand choice={choice} hand={q.hand} legal={q.legal} scale={PAYS} />
        </Frame>
      )
    }
  },
  ['run', 'q'],
)

// -------------------------------------------------------------------------------------------- Kontra or not

const KONTRA: Spec<KontraQuestion, null> = {
  id: 'kontra-or-not',
  steps: ['clear cases', 'nearer to the line'],
  make: kontraQuestion,
}

export const KontraOrNot = component(
  (p: DrillProps) => {
    const run = useRun(KONTRA, p)
    return () => <Double key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

/** The three players in the order in which they play to the first trick. */
function Order({ q }: { q: KontraQuestion }) {
  const { state } = q
  const first = forehand(state.dealer)
  const { game } = state.contract!
  return (
    <ol class="d-order">
      {[first, nextSeat(first), state.dealer].map((s, i) => (
        <li key={s} class={s === state.declarer ? 'is-decl' : undefined}>
          <b>
            <Label en={SEAT_NAME[s]} side />
          </b>
          <span>
            {s === state.declarer ? (
              <Both en={`plays ${gameWord(game)}`} de={`spielt ${gameWordDe(game)}`} />
            ) : s === 0 ? (
              <Both en="defend" de="bist Gegenspieler" />
            ) : (
              <Both en="your partner" de="dein Partner" />
            )}
          </span>
          {i === 0 && (
            <span>
              <Label en={s === 0 ? 'lead' : 'leads'} />
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

const ANSWERS = [
  { key: 'kontra', label: <Both en="Double" de="Kontra" /> },
  { key: 'silent', label: <Both en="Play on" de="Weiterspielen" /> },
]

const Double = component(
  (props: Props<KontraQuestion>) => {
    const judged = shallowRef<ReturnType<typeof doubling> | null>(null)
    return () => {
      const { run, q } = props
      const { advice } = q
      const say = (kontra: boolean): void => {
        const now = doubling(kontra, advice)
        judged.value = now
        run.answer(now.outcome)
      }
      const { reasons } = explainKontra(q.view, advice)
      // Whoever was tempted by high cards hears why they are no reason.
      const tempted =
        judged.value?.outcome === 'wrong' && reasons.find((r) => r.id === 'kontra-priced-in')
      const { contract: c, bid } = q.state
      const won = Math.round(100 * advice.declarerWins)
      const even = Math.round(100 * advice.even)
      return (
        <Frame
          run={run}
          task="You defend. Do you double before the first card?"
          panel={
            <Choices
              cols={2}
              items={ANSWERS}
              onPick={(i) => say(i === 0)}
              label="Double or play on"
            />
          }
          feedback={
            judged.value
              ? {
                  verdict: judged.value.verdict,
                  why: (
                    <>
                      <p>{rich(reasons[0]!.text)}</p>
                      {tempted && <p>{rich(tempted.text)}</p>}
                      <div
                        class="say-it-bar num"
                        role="img"
                        aria-label={`The declarer wins ${won} of 100. Even is at ${even}.`}
                      >
                        <i style={{ width: `${won}%` }} />
                        <span style={{ left: `${even}%` }} />
                      </div>
                      <p>
                        With all ten of your cards counted, the declarer wins about{' '}
                        <b class="num">{won}</b> of 100. The line is at <b class="num">{even}</b>.
                      </p>
                    </>
                  ),
                }
              : null
          }
        >
          <Order q={q} />
          <p class="d-info">
            <GameChip game={c!.game} />
            <span class="num">
              bid <b>{bid}</b>
            </span>
          </p>
          <CardRows cards={q.hand} />
        </Frame>
      )
    }
  },
  ['run', 'q'],
)
