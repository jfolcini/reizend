/** Steps through an annotated game: table, hands, running count and the thoughts behind every card. */
import { createContext } from 'preact'
import { useContext, useMemo, useState } from 'preact/hooks'

import { SEAT_NAME } from '../content/labels.ts'
import { saying } from '../content/sayings.ts'
import { parseActions, replay, type WalkStep, type Walkthrough } from '../content/walkthrough.ts'
import {
  apply,
  type Card,
  cap,
  cardText,
  GAME_NAME,
  GAME_NAME_DE,
  type GameState,
  GRAND,
  knowledge,
  NULL,
  pointsBySide,
  RAMSCH,
  type Seat,
  seatTally,
  sortHand,
  spokenBid,
  sumPoints,
  toAct,
  viewOf,
} from '../engine/index.ts'
import { Both, Count, Label, Nth } from './both.tsx'
import { Hand } from './cards.tsx'
import { useFocusOn, useInView } from './focus.ts'
import { Scope } from './gloss.tsx'
import { AnswerMark } from './mark.tsx'
import { quizOrder } from './mixed.ts'
import { rich } from './rich.tsx'
import { SpeakButton } from './speak.tsx'
import { Player, perSeat, TrickTable } from './TrickTable.tsx'

/**
 * Where "Back" and "Next" are. In a lesson they stand right under the table, above the text, so that they stay in one
 * place and the table stays in sight. The trainer has a bar at the bottom of the screen instead.
 */
export const ControlsOnTop = createContext(false)

/** The card you play in a step, if you play one. */
export function yourCard(before: GameState, step: WalkStep): Card | null {
  let g = before
  for (const a of step.do ? parseActions(step.do) : []) {
    if (a.type === 'play' && toAct(g) === 0) return a.card
    g = apply(g, a)
  }
  return null
}

/** The order of the answers, question by question; null where a step asks nothing. */
export function askOrders(w: Walkthrough): (number[] | null)[] {
  const asks = w.steps.flatMap((s) => (s.ask ? [s.ask] : []))
  const orders = quizOrder(
    asks.map((a) => ({
      q: a.q,
      options: a.options.map((o) => o.text),
      answer: a.options.findIndex((o) => o.right),
    })),
  )
  return w.steps.map((s) => (s.ask ? orders[asks.indexOf(s.ask)]! : null))
}

/** What was said last, seat by seat: the auction, or Kontra and Re until the first card lies on the table. */
function wordNotes(g: GameState): [string, string, string] {
  const said: [string, string, string] = ['', '', '']
  if (g.phase === 'play' || g.phase === 'done') {
    if (g.kontra && g.tricks.length + g.trick.length === 0) {
      said[g.kontra.by] = '“Kontra”'
      if (g.kontra.re && g.declarer !== null) said[g.declarer] = '“Re”'
    }
    return said
  }
  for (const e of g.bidding.history) {
    const word = e.kind === 'pass' ? 'weg' : e.kind === 'hold' ? 'ja' : spokenBid(e.value)
    said[e.seat] = said[e.seat] ? `${said[e.seat]}, ${word}` : cap(word)
  }
  return said.map((s) => (s ? `“${s}”` : '')) as [string, string, string]
}

/** The numbers over the table: both sides, or all three players when everybody plays alone. */
function Counts({ g }: { g: GameState }) {
  const game = g.contract!.game
  const out = knowledge(viewOf(g, 0)).trumpsOut.length
  if (game === RAMSCH) {
    // At the end the skat is somebody's as well.
    const points = g.ramsch?.result?.points ?? seatTally(g.tricks).points
    const most = Math.max(...points)
    return (
      <>
        {SEAT_NAME.map((name, s) => (
          <Count
            key={name}
            of={name}
            n={points[s]!}
            {...(most > 0 && points[s] === most ? { mark: 'gs-most' } : {})}
          />
        ))}
        <Count of="Jacks out" n={out} />
      </>
    )
  }
  const side = pointsBySide(g)
  const alone = g.declarer === 0
  const skat = g.phase === 'play' || g.phase === 'done' ? sumPoints(g.skat) : 0
  return (
    <>
      <Count of={alone ? 'You' : 'You two'} n={alone ? side.declarer + skat : side.defenders} />
      <Count of={alone ? 'They' : 'Declarer'} n={alone ? side.defenders : side.declarer} />
      <Count of="Trumps out" n={out} />
    </>
  )
}

/** "Clubs, Kontra", "Kreuz, Kontra" */
function GameName({ g }: { g: GameState }) {
  if (!g.contract) return <Label en="Before the game" />
  const doubled = g.kontra ? (g.kontra.re ? ', Kontra, Re' : ', Kontra') : ''
  const { game } = g.contract
  return <Both en={`${cap(GAME_NAME[game]!)}${doubled}`} de={`${GAME_NAME_DE[game]}${doubled}`} />
}

export interface GameStepperProps {
  game: Walkthrough
  /** Called when the last step is reached. */
  onDone?: () => void
  /** Where to begin: at a step, and with an answer to its question given. */
  at?: number
  answered?: number | null
}

// oxlint-disable-next-line eslint/complexity -- one condition for each part of the game that may be in sight
export function GameStepper({ game: w, onDone, at = 0, answered = null }: GameStepperProps) {
  const states = useMemo(() => replay(w), [w])
  const orders = useMemo(() => askOrders(w), [w])
  const onTop = useContext(ControlsOnTop)
  const [i, setI] = useState(at)
  const [open, setOpen] = useState(false)
  const [answer, setAnswer] = useState(answered)
  const step = w.steps[i]!
  const asking = !!step.ask && answer === null
  // While a question is open, the table still shows the position before the step.
  const g = states[asking ? i : i + 1]!
  // Before the announcement, sort the way most people hold a new hand: jacks first, then the suits.
  const contractGame = g.contract?.game ?? GRAND

  const trick: {
    cards: [Card | null, Card | null, Card | null]
    leader: Seat | null
    winner: Seat | null
  } = {
    cards: [null, null, null],
    leader: null,
    winner: null,
  }
  const played = !asking && step.do !== undefined && g.tricks.length > states[i]!.tricks.length
  const shown =
    g.trick.length > 0 ? { leader: g.leader, cards: g.trick } : played ? g.tricks.at(-1) : undefined
  if (shown) {
    shown.cards.forEach((c, k) => {
      trick.cards[(shown.leader + k) % 3] = c
    })
    trick.leader = shown.leader
    if ('winner' in shown) trick.winner = (shown as { winner: Seat }).winner
  }

  const go = (n: number): void => {
    setI(n)
    setAnswer(null)
    if (n === w.steps.length - 1) onDone?.()
  }
  // "Next" is switched off while a question is open, and the answers after one was chosen: the focus moves on.
  const question = useFocusOn<HTMLParagraphElement>(`${i}/${asking}`, asking)
  const next = useFocusOn<HTMLButtonElement>(`${i}/${answer}`, answer !== null)
  const why = useInView<HTMLParagraphElement>(`${i}/${answer}`, answer !== null)
  const chosen = answer === null ? undefined : step.ask?.options[answer]
  const own = chosen && !chosen.right ? yourCard(states[i]!, step) : null

  const nav = (
    <div class="gs-nav">
      <button type="button" class="btn" disabled={i === 0} onClick={() => go(i - 1)}>
        <Label en="Back" />
      </button>
      <button
        type="button"
        class="btn primary"
        ref={next}
        disabled={asking || i === w.steps.length - 1}
        onClick={() => go(i + 1)}
      >
        <Label en="Next" />
      </button>
      {onTop && (
        <span class="gs-step num">
          <span class="vh">Step </span>
          {i + 1} of {w.steps.length}
        </span>
      )}
      <label class="gs-toggle">
        <input type="checkbox" checked={open} onChange={(e) => setOpen(e.currentTarget.checked)} />{' '}
        <Both
          en={onTop ? 'their cards' : 'show their cards'}
          de={onTop ? 'ihre Karten' : 'ihre Karten zeigen'}
        />
      </label>
    </div>
  )

  return (
    <Scope class={`gs${onTop ? ' gs-ontop' : ''}`} page={i}>
      <div class="table gs-table">
        <div class="gs-info num">
          <span>
            <GameName g={g} />
          </span>
          {g.contract && contractGame !== NULL && <Counts g={g} />}
        </div>
        {open && (
          <div class="gs-open">
            {([1, 2] as const).map((s) => (
              <div key={s}>
                <p class="cap">
                  <Label en={SEAT_NAME[s]} side />
                </p>
                <Hand cards={sortHand(g.hands[s], contractGame)} size={44} align="left" />
              </div>
            ))}
          </div>
        )}
        <TrickTable
          cards={trick.cards}
          names={perSeat((seat) => (
            <Player seat={seat} tags={[g.declarer === seat && 'declarer']} />
          ))}
          notes={wordNotes(g)}
          leader={trick.leader}
          winner={trick.winner}
          size="var(--gs-trick, clamp(60px, 17vw, 78px))"
        />
        <div class="gs-hand">
          {g.hands[0].length > 0 ? (
            <Hand
              cards={sortHand(g.hands[0], contractGame)}
              size="var(--gs-hand, clamp(58px, 17vw, 74px))"
            />
          ) : (
            <p class="cap">All cards are played.</p>
          )}
        </div>
      </div>
      {onTop && nav}
      <div class="gs-text" aria-live="polite">
        {!onTop && (
          <p class="gs-count num">
            <Nth what="Step" n={i + 1} of={w.steps.length} side />
          </p>
        )}
        {step.ask && (
          <div class="gs-ask">
            <p class="q" ref={question} tabIndex={-1}>
              {rich(step.ask.q)}
            </p>
            <div class="opts">
              {orders[i]!.map((n) => {
                const o = step.ask!.options[n]!
                const mark =
                  answer === null
                    ? null
                    : o.right
                      ? 'right'
                      : answer !== n
                        ? null
                        : o.fine
                          ? 'okay'
                          : 'wrong'
                return (
                  <button
                    key={`${i}-${n}`}
                    type="button"
                    class={`opt${mark ? ` ${mark}` : ''}`}
                    disabled={answer !== null}
                    onClick={() => setAnswer(n)}
                  >
                    <span>{rich(o.text)}</span>
                    {mark && <AnswerMark is={mark} />}
                  </button>
                )
              })}
            </div>
            {chosen && (
              <p class="fb" ref={why}>
                {rich(chosen.why)}
                {own !== null && <> {rich(`The game goes on with ${cardText(own)}.`)}</>}
              </p>
            )}
          </div>
        )}
        {!asking && (
          <>
            <p>{rich(step.text)}</p>
            {step.think && <p class="gs-think">{rich(step.think)}</p>}
            {step.say && <StepSaying id={step.say} />}
          </>
        )}
        {!onTop && nav}
      </div>
    </Scope>
  )
}

function StepSaying({ id }: { id: string }) {
  const s = saying(id)
  return (
    <p class="gs-say">
      <SpeakButton text={s.de} />
      <q lang="de">{s.de}</q> <span>{s.en}</span>
    </p>
  )
}
