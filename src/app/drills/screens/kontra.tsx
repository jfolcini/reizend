/** Level 5: what to put on partner's trick, and who has run out of what. The first lead is in leads.tsx. */
import { shallowRef } from 'vue'

import { SEAT_NAME } from '../../../content/labels.ts'
import {
  type Card,
  type Game,
  type Lead,
  leadOf,
  onlyJacks,
  type Seat,
  type Suit,
  TRUMP,
} from '../../../engine/index.ts'
import { Both, Label, SuitName } from '../../../ui/both.tsx'
import { component } from '../../../ui/component.ts'
import { rich } from '../../../ui/rich.tsx'
import { Choices, Frame } from '../frame.tsx'
import type { CardQuestion } from '../gen/cards.ts'
import {
  leadName,
  leadsOf,
  type VoidQuestion,
  voidQuestion,
  type Who,
  whyVoid,
} from '../gen/kontra.ts'
import { ChoiceHand, cardFeedback, useCardChoice } from '../one-card.tsx'
import { opinionOn } from '../opinion.ts'
import { OnTable, TrickList } from '../parts.tsx'
import { ReelTable, useReel } from '../reel.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'
import { fromStack } from '../stacks.ts'
import { Asking, Watching } from './kreuz.tsx'
import { SoFar } from './so-far.tsx'

interface Props<Q> {
  run: Run<Q>
  q: Q
}

// ------------------------------------------------------------------------------------------- smear or save

const SMEAR: Spec<CardQuestion, null> = {
  id: 'smear-or-save',
  steps: ['clear cases', 'closer ones', 'long hands, any seat'],
  make: fromStack('smear-or-save'),
}

export const SmearOrSave = component(
  (p: DrillProps) => {
    const run = useRun(SMEAR, p)
    return () => <Smear key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const Smear = component(
  (props: Props<CardQuestion>) => {
    const choice = useCardChoice(props.run, props.q.view, props.q.legal, (c) =>
      opinionOn(props.q, c),
    )
    return () => {
      const { run, q } = props
      const { view, state } = q
      const declarer = state.declarer!
      return (
        <Frame
          run={run}
          task="Your partner is winning this trick. What do you put on it?"
          panel={
            <p class="d-hint">
              {choice.note
                ? rich(choice.note)
                : view.trick.length === 2
                  ? 'You play last: nobody can take it away any more.'
                  : 'The declarer plays after you. Will the trick hold?'}
            </p>
          }
          feedback={cardFeedback(choice)}
        >
          <SoFar view={view} />
          <OnTable
            cards={view.trick}
            leader={view.leader}
            roles={([0, 1, 2] as Seat[]).map((s) => (s === declarer ? 'declarer' : 'partner'))}
            seen={view}
          />
          <ChoiceHand choice={choice} hand={q.hand} legal={q.legal} />
        </Frame>
      )
    }
  },
  ['run', 'q'],
)

// ------------------------------------------------------------------------------------------- who is void

const VOID: Spec<VoidQuestion, null> = {
  id: 'who-is-void',
  steps: ['three tricks', 'four or five tricks', 'one player, all suits'],
  make: voidQuestion,
}

export const WhoHasNoneLeft = component(
  (p: DrillProps) => {
    const run = useRun(VOID, p)
    return () => <Voids key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const WHO: readonly { id: Who; en: string; de: string; said: string }[] = [
  { id: 'left', en: 'Left', de: 'Links', said: 'the left player' },
  { id: 'right', en: 'Right', de: 'Rechts', said: 'the right player' },
  { id: 'both', en: 'Both of them', de: 'Beide', said: 'both of them' },
  { id: 'nobody', en: 'Nobody so far', de: 'Bisher keiner', said: 'nobody so far' },
]

const LeadLabel = ({ lead, game }: { lead: Lead; game: Game }) =>
  lead === TRUMP ? (
    <Both en={leadName(lead, game)} de={onlyJacks(game) ? 'Buben' : 'Trümpfe'} />
  ) : (
    <SuitName suit={lead as Suit} />
  )

const Voids = component(
  (props: Props<VoidQuestion>) => {
    const reel = useReel(props.q.tricks)
    const picked = shallowRef<Lead[]>([])
    return () => {
      const { run, q } = props
      const done = run.outcome !== null
      const { game } = q
      const leads = leadsOf(game)
      const name = q.player === null ? '' : SEAT_NAME[q.player]
      const check = (): void =>
        run.answer(
          picked.value.length === q.out.length && picked.value.every((l) => q.out.includes(l))
            ? 'right'
            : 'wrong',
        )
      const missed = (c: Card, seat: Seat, trick: number): boolean =>
        q.misses.some(
          (m) =>
            m.trick === trick &&
            m.played === c &&
            m.seat === seat &&
            (q.player === null ? m.lead === q.lead : m.seat === q.player),
        )
      return (
        <Frame
          run={run}
          task={
            reel.watching
              ? 'Watch who cannot follow.'
              : q.player === null
                ? `Who has no ${leadName(q.lead, game)} left?`
                : `What has ${name} run out of?`
          }
          panel={
            reel.watching ? (
              <Watching
                reel={reel}
                total={q.tricks.length}
                hint="Look at the first card, then at the others."
              />
            ) : q.player === null ? (
              <Asking reel={reel}>
                <Choices
                  cols={2}
                  items={WHO.map((w) => ({ key: w.id, label: <Both en={w.en} de={w.de} /> }))}
                  onPick={(i) => run.answer(WHO[i]!.id === q.answer ? 'right' : 'wrong')}
                />
              </Asking>
            ) : (
              <Asking reel={reel}>
                <div class="d-toggles">
                  {leads.map((l) => (
                    <button
                      type="button"
                      key={l}
                      aria-pressed={picked.value.includes(l)}
                      onClick={() => {
                        picked.value = picked.value.includes(l)
                          ? picked.value.filter((x) => x !== l)
                          : [...picked.value, l]
                      }}
                    >
                      <LeadLabel lead={l} game={game} />
                    </button>
                  ))}
                  <button
                    type="button"
                    class="btn primary"
                    disabled={picked.value.length === 0}
                    onClick={check}
                  >
                    <Label en="Check" />
                  </button>
                </div>
              </Asking>
            )
          }
          feedback={
            done
              ? {
                  ...(q.player === null
                    ? { answer: WHO.find((w) => w.id === q.answer)!.said }
                    : {}),
                  why: whyVoid(q),
                }
              : null
          }
        >
          {done ? (
            <TrickList
              tricks={q.tricks}
              declarer={q.declarer}
              strong={missed}
              lines={q.tricks.map((t) => ({
                pale: q.player === null && leadOf(t.cards[0]!, game) !== q.lead,
              }))}
            />
          ) : (
            <ReelTable
              tricks={q.tricks}
              reel={reel}
              hand={q.hand}
              game={game}
              declarer={q.declarer}
            />
          )}
        </Frame>
      )
    }
  },
  ['run', 'q'],
)
