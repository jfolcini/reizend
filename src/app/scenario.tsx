/** Puzzle player: look at the table, decide, then hear why. */
import './scenario.css'
import { computed, type ShallowRef, shallowRef, type VNodeChild } from 'vue'

import { level } from '../content/levels.ts'
import {
  gameAtQuestion,
  pickCards,
  type Scenario,
  type ScenarioOption,
} from '../content/scenario.ts'
import {
  type Card,
  contract,
  GAME_NAME_DE,
  type Game,
  type GameState,
  GRAND,
  isJack,
  legalCards,
  NULL,
  type Suit,
  sortHand,
  whyIllegal,
  whyNotDeclare,
} from '../engine/index.ts'
import { Both, Label } from '../ui/both.tsx'
import { CardLegend } from '../ui/CardLegend.tsx'
import { Hand, SuitIcon } from '../ui/cards.tsx'
import { component, whenDrawn } from '../ui/component.ts'
import { Glossed, Scope } from '../ui/gloss.tsx'
import { AnswerMark } from '../ui/mark.tsx'
import { markDone, markMissed, type Progress, progress } from './progress.ts'
import {
  type Answer,
  asksForGame,
  type Frame,
  framesAfter,
  judge,
  optionOrder,
  sortGame,
} from './scenario-judge.ts'
import { type Given, Reasons, VerdictText } from './scenario-reasons.tsx'
import { PuzzleTable } from './scenario-table.tsx'
import { BidText, ConfirmText, spoken, twoCards } from './scenario-words.tsx'
import { Icon } from './shell-icons.tsx'
import { text } from './shell-text.tsx'
import { CONTENT, InnerHead, Missing, reveal, scenarioById } from './shell.tsx'
import { isCard, isGame, isObject, isPair, isText } from './stored.ts'
import type { Verdict } from './train-select.ts'

/**
 * The last answer, so that a solved puzzle is still solved after its position has been played out, after a look at
 * another screen and after a reload. Only the last one: whoever comes back later wants to solve it again.
 */
interface Kept {
  id: string
  answer: Answer
}
const KEPT = 'reizend.answer'
let kept: Kept | null | undefined

export function readKept(x: unknown): Kept | null {
  if (!isObject(x) || !isText(x['id']) || !isObject(x['answer'])) return null
  const { id } = x
  const { kind, card, cards, game, pick } = x['answer']
  if (kind === 'play' && isCard(card)) return { id, answer: { kind, card } }
  if (kind === 'say' && isText(pick)) return { id, answer: { kind, pick } }
  if (kind === 'discard' && isPair(cards) && (game === null || isGame(game)))
    return { id, answer: { kind, cards, game } }
  return null
}
export function lastAnswer(id: string): Answer | null {
  if (kept === undefined) {
    kept = null
    try {
      kept = readKept(JSON.parse(sessionStorage.getItem(KEPT) ?? 'null'))
    } catch {
      /* no store: remembered as long as the page lives */
    }
  }
  return kept?.id === id ? kept.answer : null
}
export function keepAnswer(k: Kept | null): void {
  kept = k
  try {
    if (k) sessionStorage.setItem(KEPT, JSON.stringify(k))
    else sessionStorage.removeItem(KEPT)
  } catch {
    /* see above */
  }
}

/** Does the remembered answer still belong to this puzzle? It may have changed since. */
function fits(s: Scenario, g: GameState, a: Answer): boolean {
  if (a.kind === 'play') return s.kind === 'play' && g.hands[0].includes(a.card)
  if (a.kind === 'discard') return twoCards(s) && a.cards.every((c) => g.hands[0].includes(c))
  return s.kind !== 'play' && !twoCards(s) && s.options.some((o) => o.pick === a.pick)
}

/** The remembered answer, judged again. Without one that fits, the puzzle starts afresh. */
function restore(s: Scenario, g: GameState): Given | null {
  const answer = lastAnswer(s.id)
  if (!answer) return null
  try {
    return fits(s, g, answer) ? { answer, judged: judge(s, g, answer), stroke: false } : null
  } catch {
    // What is in the store may be anything.
    return null
  }
}

export interface PuzzlePlayerProps {
  s: Scenario
  /** The way on after the answer. */
  next: { label: VNodeChild } & ({ href: string } | { onClick: () => void })
  onJudged?: (v: Verdict) => void
  /** Ask in any case, even if this was the last puzzle answered. */
  afresh?: boolean
}

/** "Solve it again" starts a new player, so that nothing of the first try is left over. */
export const PuzzlePlayer = component(
  (props: PuzzlePlayerProps) => {
    const round = shallowRef(0)
    return () => (
      <Round
        key={round.value}
        {...props}
        again={() => {
          keepAnswer(null)
          round.value = round.value + 1
        }}
      />
    )
  },
  ['s', 'next', 'onJudged', 'afresh'],
)

/** The rest of the deal. The question stands without it, so a mistake in it takes nothing else away. */
function framesOf(s: Scenario, g: GameState): Frame[] {
  try {
    return framesAfter(s, g)
  } catch {
    return []
  }
}

/** The cards that may be tapped. */
const allowed = (s: Scenario, g: GameState): Card[] =>
  s.kind === 'play'
    ? legalCards(g.hands[0], g.trick, g.contract!.game)
    : g.hands[0].filter((c) => s.kind !== 'push' || !isJack(c))

const whyNot = (s: Scenario, g: GameState, c: Card): string =>
  s.kind === 'push'
    ? 'Jacks stay with you. That is the usual rule.'
    : (whyIllegal(c, g.hands[0], g.trick, g.contract!.game) ?? '')

/** What is still missing before the answer can be given. */
function promptFor(s: Scenario, picked: number, game: Game | null): string {
  if (s.kind === 'play') return 'Tap the card you would play'
  if (picked === 1) return 'One more card'
  if (picked === 2) return 'Now choose the game'
  if (s.kind === 'push') return 'Tap two cards to hand on'
  return asksForGame(s) && game === null ? 'Tap two cards and choose a game' : 'Tap two cards'
}

/** The cards and the game that lie ready: those of a remembered answer, or none yet. */
function selection(a: Answer | undefined): { cards: Card[]; game: Game | null } {
  if (a?.kind === 'play') return { cards: [a.card], game: null }
  if (a?.kind === 'discard') return { cards: [...a.cards], game: a.game }
  return { cards: [], game: null }
}

/** The answer in the making: what lies ready, what may be added, and what has been given. */
function useAnswer(s: Scenario, g: GameState, before: Given | null, onGiven: (v: Verdict) => void) {
  const picked = shallowRef(selection(before?.answer).cards)
  const game = shallowRef(selection(before?.answer).game)
  const given = shallowRef(before)
  /** Why something that was tapped is not possible. */
  const note = shallowRef('')
  let givenAt = 0

  const wanted = twoCards(s) ? 2 : 1
  const legal = allowed(s, g)
  const give = (answer: Answer): void => {
    if (given.value) return
    const judged = judge(s, g, answer)
    const right = judged.verdict !== 'bad'
    const { done, missed } = progress()
    givenAt = Date.now()
    keepAnswer({ id: s.id, answer })
    given.value = { answer, judged, stroke: right && (!done[s.id] || !!missed[s.id]) }
    note.value = ''
    if (right) markDone(s.id)
    else markMissed(s.id)
    onGiven(judged.verdict)
  }
  const confirm = (): void => {
    const [one, two] = picked.value
    if (s.kind === 'play') give({ kind: 'play', card: one! })
    else give({ kind: 'discard', cards: [one!, two!], game: game.value })
  }
  const pick = (c: Card): void => {
    note.value = legal.includes(c) ? '' : whyNot(s, g, c)
    if (!legal.includes(c)) return
    if (s.kind === 'play' && picked.value[0] === c) confirm()
    else if (picked.value.includes(c)) picked.value = picked.value.filter((x) => x !== c)
    else picked.value = [...picked.value, c].slice(-wanted)
  }
  return {
    picked,
    legal,
    game,
    given,
    note,
    ready: () => picked.value.length === wanted && (!asksForGame(s) || game.value !== null),
    /** The second tap of a double tap must not skip the reasons. */
    tooSoon: () => Date.now() - givenAt < 500,
    give,
    confirm,
    pick,
    name: (x: Game): void => {
      note.value = ''
      game.value = x
    },
    refuse: (why: string): void => {
      note.value = why
    },
  }
}

const Round = component(
  (props: PuzzlePlayerProps & { again: () => void }) => {
    const g = computed(() => gameAtQuestion(props.s))
    const frames = computed(() => framesOf(props.s, g.value))
    const options = computed(() => optionOrder(props.s))
    // Only what was there when the puzzle came up counts, not the answer given in the meantime.
    const before = props.afresh ? null : restore(props.s, g.value)
    /** The first thought of a good player, for whoever does not know where to start. */
    const hint = shallowRef(false)
    const open = shallowRef(false)
    const past = shallowRef(false)
    /** Step of the rest of the deal, or null while the question is on the table. */
    const step = shallowRef<number | null>(null)
    const table = shallowRef<HTMLDivElement | null>(null)
    const choices = shallowRef<HTMLDivElement | null>(null)
    const verdict = shallowRef<HTMLHeadingElement | null>(null)
    const a = useAnswer(props.s, g.value, before, (v) => {
      // An open list of tricks would push the verdict off the screen.
      past.value = false
      props.onJudged?.(v)
    })

    // The question has done its work: bring the table to the top, so that the reasons appear right below it. The button
    // that had the focus is gone, so the keyboard goes on from the verdict.
    const byCard = props.s.kind === 'play' || twoCards(props.s)
    whenDrawn([a.given], () => {
      if (!a.given.value || a.given.value === before) return
      reveal((byCard ? table : choices).value)
      verdict.value?.focus({ preventScroll: true })
    })
    // oxlint-disable-next-line eslint/complexity -- one condition for each part of the puzzle that may be in sight
    return () => {
      const { s, next, again } = props
      const [given, picked, game, note] = [
        a.given.value,
        a.picked.value,
        a.game.value,
        a.note.value,
      ]

      const show = (n: number | null): void => {
        step.value = n
        past.value = false
        reveal(table.value)
      }
      const frame = step.value === null ? null : frames.value[step.value]!
      const help = (
        <Help
          thought={s.think.length > 1 ? s.think[0]! : null}
          prompt={byCard ? promptFor(s, picked.length, game) : null}
          note={note}
          hint={hint.value}
          onHint={() => {
            hint.value = true
          }}
        />
      )

      return (
        <Scope class={`pz${given ? ' is-judged' : ''}`}>
          <div class="pz-ask">
            <p>{text(s.situation)}</p>
            <h2>{text(s.question)}</h2>
          </div>

          <div class="pz-left" ref={table}>
            <PuzzleTable
              g={frame?.state ?? g.value}
              trick={frame?.trick ?? null}
              open={open.value}
              past={past.value}
              covered={s.level === 'ouvert' && !given}
              onPast={() => {
                past.value = !past.value
              }}
              hand={
                frame ? (
                  <Remaining g={frame.state} />
                ) : (
                  <Hand
                    cards={sortHand(g.value.hands[0], sortGame(g.value))}
                    size="var(--hand, 66px)"
                    label="your hand"
                    picked={picked}
                    {...(byCard &&
                      !given && {
                        onPick: a.pick,
                        dim: g.value.hands[0].filter((c) => !a.legal.includes(c)),
                      })}
                    {...(byCard && given && { win: pickCards(given.judged.best.pick) })}
                  />
                )
              }
              foot={
                frame && (
                  <Steps
                    words={frame.text}
                    at={step.value!}
                    of={frames.value.length}
                    onStep={(n) => {
                      step.value = n
                    }}
                    onLeave={() => show(null)}
                  />
                )
              }
            />
          </div>

          <div class="pz-right">
            {!byCard && (
              <Choices
                s={s}
                g={g.value}
                options={options.value}
                given={given}
                onSay={(pick) => a.give({ kind: 'say', pick })}
                box={choices}
              />
            )}
            {!byCard && !given && help}
            {asksForGame(s) && !given && (
              <GamePicker g={g.value} value={game} onPick={a.name} onRefuse={a.refuse} />
            )}
            <div class="pz-verdict" aria-live="polite">
              {given && <VerdictText s={s} g={g.value} given={given} heading={verdict} />}
            </div>
            {given && (
              <Reasons
                s={s}
                g={g.value}
                given={given}
                open={open.value}
                onOpen={() => {
                  open.value = !open.value
                  if (!open.value) reveal(table.value)
                }}
                onWatch={frames.value.length > 0 && step.value === null ? () => show(0) : null}
                again={again}
              >
                {text(s.takeaway)}
              </Reasons>
            )}
          </div>

          {given && <Onward next={next} tooSoon={a.tooSoon} />}
          {!given && byCard && (
            <div class="pz-bar">
              {(!a.ready() || note) && help}
              {a.ready() && (
                <button type="button" class="btn primary" onClick={a.confirm}>
                  <ConfirmText s={s} cards={picked} game={game} />
                </button>
              )}
            </div>
          )}
        </Scope>
      )
    }
  },
  ['s', 'next', 'onJudged', 'afresh', 'again'],
)

/** What to do next, why a card is not allowed, or a first thought for whoever asks for it. */
const Help = component(
  (props: {
    /** Null if the puzzle has only one, because that would be the whole solution. */
    thought: string | null
    prompt: string | null
    note: string
    hint: boolean
    onHint: () => void
  }) =>
    () => {
      const { thought, prompt, note, hint, onHint } = props
      let words: VNodeChild = prompt && <Glossed>{prompt}</Glossed>
      if (note) words = text(note)
      else if (hint && thought)
        words = (
          <>
            <b>
              <Both en="First thought" de="Erster Gedanke" side />:
            </b>{' '}
            {text(thought)}
          </>
        )
      return (
        <div class="pz-prompt">
          {words && (
            <p aria-live="polite" class={note || hint ? 'pz-note' : undefined}>
              {words}
            </p>
          )}
          {!hint && thought && (
            <button type="button" class="pz-hint" onClick={onHint}>
              <Label en="Hint" />
            </button>
          )}
        </div>
      )
    },
  ['thought', 'prompt', 'note', 'hint', 'onHint'],
)

/** Your cards in the rest of the deal: to look at, not to play. */
const Remaining = ({ g }: { g: GameState }) =>
  g.hands[0].length > 0 ? (
    <Hand cards={sortHand(g.hands[0], sortGame(g))} size="var(--hand, 66px)" label="your hand" />
  ) : (
    <p class="cap pz-empty">All cards are played.</p>
  )

/** The way through the rest of the deal, trick by trick. */
const Steps = component(
  (props: {
    words: string
    at: number
    of: number
    /** Null leads back to the question. */
    onStep: (n: number | null) => void
    /** The same after the last step, and the table comes into view again. */
    onLeave: () => void
  }) =>
    () => {
      const { words, at, of, onStep, onLeave } = props
      return (
        <div class="pz-steps">
          <p aria-live="polite">{text(words)}</p>
          <div class="a-row">
            <button type="button" class="btn" onClick={() => onStep(at > 0 ? at - 1 : null)}>
              <Label en="Back" />
            </button>
            {at < of - 1 ? (
              <button type="button" class="btn primary" onClick={() => onStep(at + 1)}>
                <Label en="Next trick" />
              </button>
            ) : (
              <button type="button" class="btn primary" onClick={onLeave}>
                <Label en="Back to the question" />
              </button>
            )}
            <span class="num">
              {at + 1} of {of}
            </span>
          </div>
        </div>
      )
    },
  ['words', 'at', 'of', 'onStep', 'onLeave'],
)

/** After the answer the best option and the learner's own get a mark; the others step back. */
function markOf(o: ScenarioOption, given: Given | null): 'right' | 'okay' | 'wrong' | 'off' | null {
  if (!given) return null
  if (o.verdict === 'best') return 'right'
  if (given.answer.kind !== 'say' || given.answer.pick !== o.pick) return 'off'
  return o.verdict === 'fine' ? 'okay' : 'wrong'
}

/** Bids, words and written options, one button each. */
const Choices = component(
  (props: {
    s: Scenario
    g: GameState
    options: readonly ScenarioOption[]
    given: Given | null
    onSay: (pick: string) => void
    box: Readonly<ShallowRef<HTMLDivElement | null>>
  }) =>
    () => {
      const { s, g, options, given, onSay, box } = props
      return (
        <div class="opts" ref={box}>
          {options.map((o) => {
            const mark = markOf(o, given)
            return (
              <button
                key={o.pick}
                type="button"
                class={`opt${mark ? ` ${mark}` : ''}`}
                data-pick={o.pick}
                aria-disabled={given ? 'true' : undefined}
                onClick={() => onSay(o.pick)}
              >
                {spoken(s) ? <BidText pick={o.pick} g={g} /> : <span>{text(o.pick)}</span>}
                {mark && mark !== 'off' && <AnswerMark is={mark} />}
              </button>
            )
          })}
        </div>
      )
    },
  ['s', 'g', 'options', 'given', 'onSay', 'box'],
)

/** The way on. It takes the place of the button that gave the answer. */
function Onward({ next, tooSoon }: { next: PuzzlePlayerProps['next']; tooSoon: () => boolean }) {
  return (
    <div class="pz-bar">
      {'href' in next ? (
        <a
          class="btn primary"
          href={next.href}
          onClick={(e) => {
            if (tooSoon()) e.preventDefault()
          }}
        >
          {next.label}
        </a>
      ) : (
        <button
          type="button"
          class="btn primary"
          onClick={() => {
            if (!tooSoon()) next.onClick()
          }}
        >
          {next.label}
        </button>
      )}
    </div>
  )
}

/** The six games to choose from after picking up the skat. */
const GAME_CHOICES = [0, 1, 2, 3, GRAND, NULL] as const

const GamePicker = component(
  (props: {
    g: GameState
    value: Game | null
    onPick: (x: Game) => void
    /** Called with the reason when a game is not possible. */
    onRefuse: (why: string) => void
  }) =>
    () => {
      const { g, value, onPick, onRefuse } = props
      const two = g.hands[0].slice(0, 2)
      return (
        <fieldset class="seg pz-games">
          <legend>
            <Both en="And what do you play?" de="Und was spielst du?" side />
          </legend>
          {GAME_CHOICES.map((x) => {
            // Null has a fixed value; if the bid was higher, it is not on offer.
            const no = whyNotDeclare(g, contract(x), two)
            return (
              <button
                key={x}
                type="button"
                aria-pressed={value === x}
                aria-disabled={no ? 'true' : undefined}
                onClick={() => (no ? onRefuse(no) : onPick(x))}
              >
                {x < 4 && <SuitIcon suit={x as Suit} />}
                <span lang="de">{GAME_NAME_DE[x]}</span>
              </button>
            )
          })}
        </fieldset>
      )
    },
  ['g', 'value', 'onPick', 'onRefuse'],
)

/** The next puzzle of the same level that is not solved yet, looking forward first. */
export function nextPuzzle(id: string, p: Progress, all = CONTENT.scenarios): string | null {
  const me = all.find((x) => x.id === id)
  const list = all.filter((x) => x.level === me?.level)
  const here = list.findIndex((x) => x.id === id)
  const order = [...list.slice(here + 1), ...list.slice(0, Math.max(0, here))]
  return order.find((x) => !p.done[x.id] || p.missed[x.id])?.id ?? null
}

export function PuzzleScreen({ id }: { id: string }) {
  const p = progress()
  const s = scenarioById(id)
  if (!s) return <Missing what="puzzle" />
  const l = level(s.level)
  const list = CONTENT.scenarios.filter((x) => x.level === s.level)
  const to = nextPuzzle(id, p)
  // After the last new puzzle the way leads back to those that went wrong. Say so, or it looks like a mistake.
  const back = to && p.missed[to] ? scenarioById(to) : null
  return (
    <div class={`ipage lv-${s.level}`}>
      <InnerHead
        back={`#train-${s.level}`}
        backLabel={`Back to level ${l.n}`}
        title={s.title}
        titleDe={s.titleDe}
      >
        {list.findIndex((x) => x.id === id) + 1} of {list.length}
      </InnerHead>
      <PuzzlePlayer
        key={id}
        s={s}
        next={
          to
            ? {
                label: back ? (
                  <Both en={`Win back: ${back.title}`} de={`Noch einmal: ${back.titleDe}`} />
                ) : (
                  <Label en="Next puzzle" />
                ),
                href: `#puzzle-${to}`,
              }
            : {
                label: <Both en={`Back to level ${l.n}`} de={`Zurück zu Stufe ${l.n}`} />,
                href: `#train-${s.level}`,
              }
        }
      />
      <CardLegend />
    </div>
  )
}

export const VerdictIcon = ({ v }: { v: Verdict }) => (
  <span
    class={`mx-mark is-${v}`}
    role="img"
    aria-label={{ best: 'right', fine: 'playable', bad: 'missed' }[v]}
  >
    <Icon name={v === 'bad' ? 'close' : 'done'} />
  </span>
)
