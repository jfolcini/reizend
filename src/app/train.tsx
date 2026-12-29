/** Practice: the mixed set on top, and for every level its lesson, games, drills and puzzles. */

import { computed, type VNodeChild } from 'vue'

import { GAMES } from '../content/games/index.ts'
import type { LabelText } from '../content/labels.ts'
import { inlineTitle, LEVELS, type LevelId, level } from '../content/levels.ts'
import { gameAtQuestion, type Scenario } from '../content/scenario.ts'
import { SCENARIOS } from '../content/scenarios/index.ts'
import { replay, type Walkthrough } from '../content/walkthrough.ts'
import {
  type Card,
  cap,
  GAME_NAME_DE,
  type GameState,
  GRAND,
  NULL,
  positionOf,
} from '../engine/index.ts'
import { LevelMark } from '../lessons/kit.tsx'
import { Both, Label } from '../ui/both.tsx'
import { CardFace } from '../ui/cards.tsx'
import { component } from '../ui/component.ts'
import { Scope } from '../ui/gloss.tsx'
import { rich } from '../ui/rich.tsx'
import { DRILLS, type Drill } from './drills/index.tsx'
import {
  countWord,
  DRILL_GOAL,
  lessonHref,
  levelSteps,
  type Step,
  tableOffers,
} from './learn-next.ts'
import { progressText, promise } from './learn.tsx'
import { type Progress, progress } from './progress.ts'
import { Icon } from './shell-icons.tsx'
import { Coaster, LevelMat, Tally } from './shell-tally.tsx'
import { CONTENT, go, OptionsLink } from './shell.tsx'
import { loadRun, MIXED_SIZE, startOver } from './train-select.ts'

/** The corner of a card, large enough to read: the picture beside a puzzle or a game. */
const Corner = ({ c }: { c: Card }) => (
  <span class="a-corner" aria-hidden="true">
    <CardFace c={c} />
  </span>
)

export function TrainScreen() {
  const p = progress()
  const run = loadRun((id) => CONTENT.scenarios.some((s) => s.id === id))
  const going = run && run.results.length > 0 && run.results.length < run.ids.length ? run : null
  const missed = CONTENT.scenarios.filter((s) => p.missed[s.id])
  return (
    <Scope class="train">
      <div class="train-top">
        <header class="field-head">
          <h1 lang="de">Üben</h1>
          <p>Practice, one question at a time.</p>
          <OptionsLink />
        </header>
        {CONTENT.scenarios.length > 0 && (
          <Coaster ring="all" class="mixed-mat">
            <h2>
              <Label en="Mixed set" />
            </h2>
            <p>
              {going
                ? `You are at number ${going.results.length + 1} of ${going.ids.length}.`
                : missed.length > 0
                  ? `Puzzles from the levels you have reached. ${
                      missed.length === 1
                        ? 'The one you missed comes first.'
                        : `The ${countWord(Math.min(missed.length, MIXED_SIZE))} you missed come first.`
                    }`
                  : 'Up to ten puzzles from the levels you have reached, in no particular order. At the table nobody tells you the topic either.'}
            </p>
            <p class="a-row">
              <a class="btn primary" href="#mixed" {...(going ? {} : { onClick: startOver })}>
                <Label en={going ? 'Go on' : 'Start'} />
              </a>
              {going && (
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    startOver()
                    go({ at: 'mixed' })
                  }}
                >
                  <Label en="Start over" />
                </button>
              )}
            </p>
          </Coaster>
        )}
      </div>
      <div class="a-sheet">
        <section>
          <h2 class="a-h">
            <Both en="By level" de="Nach Stufen" side />
          </h2>
          <ul class="a-rows two">
            {LEVELS.map((l) => {
              const steps = levelSteps(l.id, p, CONTENT)
              const done = steps.filter((s) => s.state === 'done').length
              return (
                <li key={l.id} class={`lv-${l.id}`}>
                  <a class="a-item" href={`#train-${l.id}`}>
                    <LevelMat id={l.id} steps={steps} />
                    <span class="a-item-t">
                      <b class="a-item-de" lang="de">
                        {l.de}
                      </b>
                      <small>
                        <Both en={l.title} de={l.titleDe} side />
                      </small>
                    </span>
                    <span class="a-item-s num">
                      {`${done} of ${steps.length}`}
                      <Icon name="next" />
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
        </section>
        {DRILLS.length > 0 && (
          <section>
            <h2 class="a-h">
              <Both en="All drills" de="Alle Übungen" side />
            </h2>
            <ul class="a-chips">
              {DRILLS.map((d) => (
                <li key={d.id} class={`lv-${d.level}`}>
                  <a class="a-chip" href={`#drill-${d.id}`}>
                    <span class="a-chip-m">
                      <LevelMark id={d.level} />
                    </span>
                    <Both en={d.title} de={d.titleDe} />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Scope>
  )
}

/** Links to all levels, the way the lessons have them. */
const LevelStrip = ({ id }: { id: LevelId }) => (
  <nav class="lvl-strip" aria-label="Levels">
    {LEVELS.map((x) => (
      <a
        key={x.id}
        href={`#train-${x.id}`}
        aria-current={x.id === id ? 'page' : undefined}
        aria-label={`Level ${x.n}: ${x.de}, ${inlineTitle(x)}`}
      >
        <LevelMark id={x.id} />
      </a>
    ))}
  </nav>
)

const STATE = { new: null, begun: 'begun', done: 'solved', missed: 'try again' } as const

const State = ({ state, done = STATE.done }: { state: Step['state']; done?: LabelText }) => {
  const word = state === 'done' ? done : STATE[state]
  return (
    <span class={`a-item-s is-${state}`}>
      {word && <Label en={word} />}
      <Icon name={state === 'done' ? 'done' : state === 'missed' ? 'again' : 'next'} />
    </span>
  )
}

const Row = component(
  (props: {
    href: string
    pic: VNodeChild
    title: VNodeChild
    sub?: VNodeChild
    side: VNodeChild
    onClick?: () => void
  }) =>
    () => {
      const { href, pic, title, sub, side, onClick } = props
      return (
        <li>
          <a class="a-item" href={href} {...(onClick ? { onClick } : {})}>
            {pic}
            <span class="a-item-t">
              <b>{title}</b>
              {sub && <small>{sub}</small>}
            </span>
            {side}
          </a>
        </li>
      )
    },
  ['href', 'pic', 'title', 'sub', 'side', 'onClick'],
)

export function LevelScreen({ id }: { id: LevelId }) {
  const p = progress()
  const l = level(id)
  const steps = levelSteps(id, p, CONTENT)
  const state = (kind: Step['kind'], key: string): Step['state'] =>
    steps.find((s) => s.kind === kind && s.id === key)?.state ?? 'new'
  const games = GAMES.filter((g) => g.level === id)
  const drills = DRILLS.filter((d) => d.level === id)
  const puzzles = SCENARIOS.filter((s) => s.level === id)
  const count = progressText(steps)
  return (
    <Scope class={`train lv-${id}`}>
      <div class="lvl-top">
        <LevelStrip id={id} />
        <header class="lvl-head">
          <div>
            <h1 lang="de">{l.de}</h1>
            <p class="lvl-title">
              <Both en={`Level ${l.n}: ${inlineTitle(l)}`} de={l.titleDe} />
            </p>
            <p class="lvl-promise">{promise(l)}</p>
          </div>
          <LevelMat
            id={id}
            steps={steps}
            label={count ? `Done: ${count}` : `Nothing done yet, ${steps.length} things to do`}
          />
        </header>
      </div>
      <div class="a-sheet">
        <section>
          <h2 class="a-h">
            <Both en="Read and watch" de="Lesen und zusehen" side />
          </h2>
          <ul class="a-rows two">
            <Row
              href={lessonHref(id)}
              pic={
                <span class="a-corner is-field" aria-hidden="true">
                  <LevelMark id={id} />
                </span>
              }
              title={<Both en="The lesson" de="Die Lektion" side />}
              sub={`${l.minutes} minutes, with things to try`}
              side={<State state={state('lesson', id)} done="read" />}
            />
            {games.map((g) => (
              <Row
                key={g.id}
                href={`#game-${g.id}`}
                pic={<GameCorner game={g} />}
                title={<Both en={g.title} de={g.titleDe} />}
                sub={<Both en="A whole game with comments" de="Ein ganzes Spiel, erklärt" />}
                side={<State state={state('game', g.id)} done="watched" />}
              />
            ))}
          </ul>
        </section>
        {drills.length > 0 && (
          <section>
            <h2 class="a-h">
              <Both en="Drills" de="Übungen" side />
            </h2>
            <p class="a-p">
              Endless and quick. {cap(countWord(DRILL_GOAL))} right answers earn a stroke on the
              mat, and the longest run is remembered.
            </p>
            <ul class="a-rows two">
              {drills.map((d) => (
                <DrillRow key={d.id} d={d} p={p} state={state('drill', d.id)} />
              ))}
            </ul>
          </section>
        )}
        {puzzles.length > 0 && (
          <section>
            <h2 class="a-h">
              <Both en="Puzzles" de="Aufgaben" side />
            </h2>
            <p class="a-p">
              You hold the cards and one decision matters. The reasons come afterwards.
            </p>
            <ul class="a-rows two">
              {puzzles.map((s, i) => (
                <PuzzleRow key={s.id} s={s} i={i} state={state('puzzle', s.id)} />
              ))}
            </ul>
          </section>
        )}
        {drills.length + puzzles.length === 0 && (
          <p class="a-p">The drills and puzzles of this level are still being written.</p>
        )}
        <LevelEnd id={id} steps={steps} />
      </div>
    </Scope>
  )
}

const GameCorner = component(
  (props: { game: Walkthrough }) => {
    const c = computed(() => replay(props.game).at(-1)!.tricks[0]?.cards[0])
    return () => <Corner c={c.value ?? 31} />
  },
  ['game'],
)

function DrillRow({ d, p, state }: { d: Drill; p: Progress; state: Step['state'] }) {
  const r = p.drills[d.id]
  return (
    <Row
      href={`#drill-${d.id}`}
      pic={
        <span class="a-corner is-tally" aria-hidden="true">
          <Tally n={Math.min(r?.right ?? 0, DRILL_GOAL)} of={DRILL_GOAL} />
        </span>
      }
      title={<Both en={d.title} de={d.titleDe} />}
      sub={
        <>
          {rich(d.blurb)}
          {r && r.total > 0 && (
            <span class="a-rec num">
              {r.right} of {r.total} right, best run {r.best}
            </span>
          )}
        </>
      }
      side={<State state={state} done="done" />}
    />
  )
}

const TRUMP_WORD = (g: GameState): string => {
  const c = g.contract!
  return `${c.game === GRAND || c.game === NULL ? 'a ' : ''}*${GAME_NAME_DE[c.game]}*`
}

/** What kind of question it is and where you sit, without a word about the answer. */
export function roleLine(s: Scenario, g: GameState): string {
  const seat = positionOf(0, g.dealer)
  if (g.phase === 'bidding') return `The auction, you sit in ${seat}`
  if (g.phase === 'skat') return 'You have won the auction'
  if (g.phase === 'push') return 'Schieberamsch, the skat is with you'
  if (g.ramsch) return 'Ramsch, everybody plays alone'
  if (g.phase === 'declare' || s.kind === 'discard') return 'Twelve cards, two have to go'
  if (g.declarer === 0) return `You play ${TRUMP_WORD(g)} alone`
  return `You defend against ${TRUMP_WORD(g)}`
}

const PuzzleRow = component(
  (props: { s: Scenario; i: number; state: Step['state'] }) => {
    const look = computed(() => {
      const g = gameAtQuestion(props.s)
      // The card on the table if there is one, else what the skat brought, else one of the hand, never the same.
      const hand = g.hands[0]
      const c =
        g.trick[0] ?? (g.phase === 'declare' ? g.dealt.skat[0] : hand[(props.i * 3) % hand.length]!)
      return { c, role: roleLine(props.s, g) }
    })
    return () => {
      const { s, state } = props
      return (
        <Row
          href={`#puzzle-${s.id}`}
          pic={<Corner c={look.value.c} />}
          title={<Both en={s.title} de={s.titleDe} />}
          sub={rich(look.value.role)}
          side={<State state={state} />}
        />
      )
    }
  },
  ['s', 'i', 'state'],
)

/** Below the lists: on to the next level, or to the table. */
function LevelEnd({ id, steps }: { id: LevelId; steps: readonly Step[] }) {
  const l = level(id)
  const next = LEVELS[l.n]
  const complete = steps.length > 0 && steps.every((s) => s.state === 'done')
  return (
    <p class="lvl-end">
      {tableOffers(id).map((x) => (
        <a key={x.href} class="btn" href={x.href}>
          <Both side en={x.en} de={x.de} />
        </a>
      ))}
      {next && (
        <a class={complete ? 'btn primary' : 'btn'} href={`#train-${next.id}`}>
          <Both
            en={`Level ${next.n}: ${inlineTitle(next)}`}
            de={`Stufe ${next.n}: ${next.titleDe}`}
          />
        </a>
      )}
    </p>
  )
}
