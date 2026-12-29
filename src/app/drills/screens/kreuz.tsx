/** Level 4: count trumps down, keep one running sum, make the plan. */
import { shallowRef } from 'vue'

import { cap, cardText, isTrump, sumPoints } from '../../../engine/index.ts'
import { Both, Label, Nth } from '../../../ui/both.tsx'
import { component, type Slotted } from '../../../ui/component.ts'
import { Glossed } from '../../../ui/gloss.tsx'
import { rich } from '../../../ui/rich.tsx'
import { Frame, NumberChoices } from '../frame.tsx'
import { plural } from '../gen/common.ts'
import {
  type CountdownQuestion,
  countdownQuestion,
  type PlanQuestion,
  type PointsQuestion,
  planQuestion,
  planVerdict,
  pointsQuestion,
  pointsSlip,
  whyCountdown,
  whyPoints,
} from '../gen/kreuz.ts'
import { Bill, CardRows, CardTag, GameChip, TrickList } from '../parts.tsx'
import { type Reel, ReelTable, useReel } from '../reel.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'

interface Props<Q> {
  run: Run<Q>
  q: Q
}

/** The panel while tricks go by: what to do, and one button that stays where it is. */
export const Watching = ({ reel, total, hint }: { reel: Reel; total: number; hint: string }) => (
  <>
    <p class="d-hint num">
      <Nth what="Trick" n={(reel.at ?? 0) + 1} of={total} side />. <Glossed>{hint}</Glossed>
    </p>
    <button type="button" class="btn primary d-go" onClick={reel.forward}>
      {reel.last ? (
        <Both en="Turn over, ask me" de="Umdrehen und fragen" />
      ) : (
        <Label en="Next trick" />
      )}
    </button>
  </>
)

/** Answers with the way back to the first trick above them. */
export const Asking = ({ reel }: { reel: Reel }, { slots }: Slotted) => (
  <>
    <button type="button" class="d-link is-left" onClick={reel.again}>
      <Both en="Show the tricks again" de="Stiche noch einmal zeigen" side />
    </button>
    {slots.default?.()}
  </>
)

// ----------------------------------------------------------------------------------------- trump countdown

const COUNTDOWN: Spec<CountdownQuestion, null> = {
  id: 'trump-countdown',
  steps: ['two or three tricks', 'four or five tricks', 'five to seven tricks'],
  make: countdownQuestion,
}

export const TrumpCountdown = component(
  (p: DrillProps) => {
    const run = useRun(COUNTDOWN, p)
    return () => <Countdown key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const Countdown = component(
  (props: Props<CountdownQuestion>) => {
    const reel = useReel(props.q.tricks)
    return () => {
      const { run, q } = props
      const done = run.outcome !== null
      const { game } = q.contract
      return (
        <Frame
          run={run}
          task={
            reel.watching
              ? 'Watch the tricks and count the trumps down.'
              : 'How many trumps are still out?'
          }
          panel={
            reel.watching ? (
              <Watching
                reel={reel}
                total={q.tricks.length}
                hint={
                  reel.at === 0
                    ? 'Start with eleven minus yours.'
                    : 'Only the trumps of the others count.'
                }
              />
            ) : (
              <Asking reel={reel}>
                <NumberChoices
                  cols={5}
                  options={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]}
                  onPick={(n) => run.answer(n === q.answer ? 'right' : 'wrong')}
                />
              </Asking>
            )
          }
          feedback={done ? { answer: String(q.answer), why: whyCountdown(q) } : null}
        >
          {reel.watching && (
            <p class={`d-info${reel.at === 0 ? '' : ' is-extra'}`}>
              <GameChip game={game} />
            </p>
          )}
          {done ? (
            <TrickList
              tricks={q.tricks}
              declarer={q.declarer}
              head={{ en: 'out', de: 'draußen' }}
              start={{
                text: '11 minus yours',
                value: q.counts[0],
              }}
              strong={(c, seat) => seat !== 0 && isTrump(c, game)}
              lines={q.tricks.map((_, i) => ({
                after: q.counts[i + 1],
                change:
                  q.counts[i]! > q.counts[i + 1]!
                    ? `−${q.counts[i]! - q.counts[i + 1]!}`
                    : undefined,
                pale: q.counts[i] === q.counts[i + 1],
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

// ------------------------------------------------------------------------------------------ running points

const POINTS: Spec<PointsQuestion, null> = {
  id: 'running-points',
  steps: ['three tricks', 'four or five tricks', 'six to eight tricks'],
  make: pointsQuestion,
}

export const RunningCount = component(
  (p: DrillProps) => {
    const run = useRun(POINTS, p)
    return () => <Points key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const Points = component(
  (props: Props<PointsQuestion>) => {
    const reel = useReel(props.q.tricks)
    const chosen = shallowRef<number | null>(null)
    return () => {
      const { run, q } = props
      const done = run.outcome !== null
      const alone = q.declarer === 0
      const mine = (winner: number): boolean => (winner === q.declarer) === alone
      const partner = 3 - q.declarer
      const slip = chosen.value === null ? null : pointsSlip(q, chosen.value)
      const pick = (n: number): void => {
        chosen.value = n
        run.answer(n === q.answer ? 'right' : 'wrong')
      }
      return (
        <Frame
          run={run}
          task={
            reel.watching
              ? alone
                ? 'You play alone. Add up your own points.'
                : `You defend with ${partner === 1 ? 'Left' : 'Right'}. Add up your points together.`
              : alone
                ? 'How many points do you have, skat included?'
                : 'How many points do you two have?'
          }
          panel={
            reel.watching ? (
              <Watching
                reel={reel}
                total={q.tricks.length}
                hint={
                  reel.at === 0 && alone
                    ? 'Start with what is in the skat.'
                    : 'Forget the tricks of the other side.'
                }
              />
            ) : (
              <Asking reel={reel}>
                <NumberChoices options={q.options} onPick={pick} />
              </Asking>
            )
          }
          feedback={
            done
              ? {
                  answer: String(q.answer),
                  why: (
                    <p>
                      {slip && `${slip} `}
                      {rich(whyPoints(q))}
                    </p>
                  ),
                }
              : null
          }
        >
          {done ? (
            <TrickList
              tricks={q.tricks}
              declarer={q.declarer}
              head={{ en: 'points', de: 'Augen' }}
              {...(q.skat
                ? { start: { text: <Both en="In the skat" de="Im Skat" side />, value: q.sums[0] } }
                : {})}
              strong={(c, _seat, i) => mine(q.tricks[i]!.winner) && sumPoints([c]) > 0}
              lines={q.tricks.map((t, i) => ({
                after: q.sums[i + 1],
                change: mine(t.winner) ? `+${t.points}` : undefined,
                pale: !mine(t.winner),
              }))}
            />
          ) : (
            <ReelTable
              tricks={q.tricks}
              reel={reel}
              hand={q.hand}
              game={q.contract.game}
              declarer={q.declarer}
              extra={
                q.skat && reel.at === 0 ? (
                  <p class="d-tags">
                    <Both en="You put away" de="Du hast gedrückt" side />{' '}
                    {q.skat.map((c) => (
                      <CardTag key={c} c={c} />
                    ))}
                  </p>
                ) : undefined
              }
            />
          )}
        </Frame>
      )
    }
  },
  ['run', 'q'],
)

// --------------------------------------------------------------------------------------------- plan for 61

const PLAN: Spec<PlanQuestion, null> = {
  id: 'plan-61',
  steps: ['three numbers', 'what can it cost', 'harder hands'],
  make: planQuestion,
}

export const PlanFor61 = component(
  (p: DrillProps) => {
    const run = useRun(PLAN, p)
    return () => <Plan key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

interface Line {
  ask: string
  hint: string
  options: readonly number[]
  answer: number
  /** Name on the bill, and what stands behind the number. */
  name: string
  de: string
  proof: string
}

const Plan = component(
  (props: Props<PlanQuestion>) => {
    const said = shallowRef<number[]>([])
    return () => {
      const { run, q } = props
      const names = (cs: readonly number[]): string => cs.map((c) => cardText(c)).join(' ')
      const lines: Line[] = [
        {
          ask: 'How many trumps are out?',
          hint: 'Eleven minus the ones you hold.',
          options: q.outOptions,
          answer: q.out.length,
          name: 'Trumps out',
          de: 'Trümpfe draußen',
          proof: names(q.out),
        },
        {
          ask: 'How many points are safe in the skat?',
          hint: 'They count for you, whatever happens.',
          options: q.safeOptions,
          answer: q.safe,
          name: 'In the skat',
          de: 'Im Skat',
          proof: names(q.skat),
        },
        {
          ask: 'How many losers do you hold outside trumps?',
          hint: 'Aces win, and what follows them without a gap. The rest can lose.',
          options: q.loserOptions,
          answer: q.losers.length,
          name: 'Losers',
          de: 'Abzugeben',
          proof: names(q.losers),
        },
      ]
      if (run.step >= 2)
        lines.push({
          ask: 'What can those losers cost at the very worst?',
          hint: 'Two of their best side cards fall on each.',
          options: q.costOptions,
          answer: q.cost,
          name: 'At worst',
          de: 'Schlimmstenfalls',
          proof: names(q.worst),
        })
      const at = said.value.length
      const line = lines[Math.min(at, lines.length - 1)]!
      const done = run.outcome !== null
      const pick = (n: number): void => {
        const all = [...said.value, n]
        said.value = all
        if (all.length === lines.length)
          run.answer(all.every((x, i) => x === lines[i]!.answer) ? 'right' : 'wrong')
      }
      const wrong = said.value.filter((x, i) => x !== lines[i]!.answer).length
      return (
        <Frame
          run={run}
          task={
            done ? (
              'That is your plan.'
            ) : (
              <>
                {line.ask}
                <small>{line.hint}</small>
              </>
            )
          }
          panel={
            <>
              <p class="d-hint num is-extra">
                <Nth what="Number" n={at + 1} of={lines.length} side />
              </p>
              <NumberChoices
                cols={line.options.length > 5 ? 3 : 5}
                options={line.options}
                onPick={pick}
              />
            </>
          }
          feedback={
            done
              ? {
                  why: (
                    <p>
                      {wrong > 0 && `${cap(plural(wrong, 'number was', 'numbers were'))} off. `}
                      {rich(planVerdict(q))}
                    </p>
                  ),
                }
              : null
          }
        >
          <p class="d-info">
            <GameChip game={q.game} />
            <span>Skat: {rich(names(q.skat))}</span>
          </p>
          <CardRows cards={q.hand} dim={(c) => at > 2 && !q.losers.includes(c)} />
          {at > 0 && (
            <Bill
              rows={said.value.map((x, i) => ({
                key: lines[i]!.name,
                text: (
                  <>
                    <Both en={lines[i]!.name} de={lines[i]!.de} side />{' '}
                    <small>{rich(lines[i]!.proof)}</small>
                  </>
                ),
                value:
                  x === lines[i]!.answer ? (
                    lines[i]!.answer
                  ) : (
                    <>
                      <s>{x}</s> {lines[i]!.answer}
                    </>
                  ),
              }))}
            />
          )}
        </Frame>
      )
    }
  },
  ['run', 'q'],
)
