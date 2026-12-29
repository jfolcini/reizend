/** Which card do you lead? Level 5 asks it against suit games, level 6 against Grand and Null. */
import { SEAT_NAME } from '../../../content/labels.ts'
import {
  type Game,
  NULL,
  nextSeat,
  type Seat,
  spokenBid,
  type View,
} from '../../../engine/index.ts'
import { Both, Label } from '../../../ui/both.tsx'
import { component } from '../../../ui/component.ts'
import { NoneLeft } from '../../seen.tsx'
import { Frame } from '../frame.tsx'
import type { CardQuestion } from '../gen/cards.ts'
import { gameWord, gameWordDe } from '../gen/common.ts'
import { ChoiceHand, cardFeedback, useCardChoice } from '../one-card.tsx'
import { opinionOn } from '../opinion.ts'
import { GameChip } from '../parts.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'
import { fromStack } from '../stacks.ts'
import { SoFar } from './so-far.tsx'

const FIRST: Spec<CardQuestion, null> = {
  id: 'first-lead',
  steps: ['clear cases', 'closer ones', 'later, from any seat'],
  make: fromStack('first-lead'),
}

export const FirstLead = component(
  (p: DrillProps) => {
    const run = useRun(FIRST, p)
    return () => <Lead key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const NO_TRUMP: Spec<CardQuestion, null> = {
  id: 'lead-no-trump',
  steps: ['against a Grand', 'against a Null', 'both, little to go by'],
  make: fromStack('lead-no-trump'),
}

export const LeadNoTrump = component(
  (p: DrillProps) => {
    const run = useRun(NO_TRUMP, p)
    return () => <Lead key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

/** You, then the others in the order they play, and what they have shown. The lead depends on who comes next. */
function OrderStrip({ declarer, game, view }: { declarer: Seat; game: Game; view: View }) {
  return (
    <ol class="d-order">
      {([0, 1, 2] as Seat[]).map((s) => (
        <li key={s} class={s === declarer ? 'is-decl' : undefined}>
          <b>
            <Label en={SEAT_NAME[s]} side />
          </b>
          <span>
            {s === 0 ? (
              <Label en="lead" />
            ) : s === declarer ? (
              <Both en={`plays ${gameWord(game)}`} de={`spielt ${gameWordDe(game)}`} />
            ) : (
              <Both en="your partner" de="dein Partner" />
            )}
          </span>
          {s !== 0 && <NoneLeft v={view} seat={s} />}
        </li>
      ))}
    </ol>
  )
}

const Lead = component(
  (props: { run: Run<CardQuestion>; q: CardQuestion }) => {
    const choice = useCardChoice(props.run, props.q.view, props.q.legal, (c) =>
      opinionOn(props.q, c),
    )
    return () => {
      const { run, q } = props
      const { view, state } = q
      const { game } = state.contract!
      const first = view.tricks.length === 0
      const hint =
        game === NULL
          ? 'The declarer must not take a trick. Look for the hole.'
          : nextSeat(0) === state.declarer
            ? 'The declarer plays right after you, your partner last.'
            : 'Your partner plays right after you, the declarer last.'
      return (
        <Frame
          run={run}
          task={
            first
              ? 'You defend and lead to the first trick. Which card?'
              : 'You defend, have won a trick and lead for the first time. Which card?'
          }
          panel={<p class="d-hint">{hint}</p>}
          feedback={cardFeedback(choice)}
        >
          <OrderStrip declarer={state.declarer!} game={game} view={view} />
          {first ? (
            <p class="d-info">
              <GameChip game={game} />
              <span class="num">
                bid <b>{state.bid}</b>, <i lang="de">{spokenBid(state.bid)}</i>
              </span>
            </p>
          ) : (
            <SoFar view={view} />
          )}
          <ChoiceHand choice={choice} hand={q.hand} legal={q.legal} />
        </Frame>
      )
    }
  },
  ['run', 'q'],
)
