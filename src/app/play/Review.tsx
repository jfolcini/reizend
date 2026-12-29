/** The game trick by trick, the words before it, and all cards open: what there is to learn from a deal. */
import { shallowRef, type VNodeChild } from 'vue'

import type { Ai } from '../../ai/types.ts'
import { type MoveReview, summarize } from '../../coach/index.ts'
import { LEVELS, level } from '../../content/levels.ts'
import { type Card, type GameState, list, type Seat, sortHand } from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { CardRef, Hand } from '../../ui/cards.tsx'
import { component } from '../../ui/component.ts'
import { Scope } from '../../ui/gloss.tsx'
import { rich } from '../../ui/rich.tsx'
import { reached } from '../learn-next.ts'
import { progress } from '../progress.ts'
import { SayingLine } from './Coach.tsx'
import { Dot, TONE } from './Dot.tsx'
import { MissedChance, MoveDetail } from './MoveDetail.tsx'
import { nameOf, PEOPLE } from './people.ts'
import { wordFor } from './review.ts'
import { type Deal, type Move, positionBefore } from './state.ts'
import type { Table } from './table.ts'
import { gameEn } from './words.ts'

/** All thirty-two cards as they were dealt. */
function AllHands({ g }: { g: GameState }) {
  const game = g.contract?.game ?? 4
  const put = g.pickedUp ? g.skat : null
  return (
    <div class="pl-hands">
      {([0, 1, 2] as Seat[]).map((s) => (
        <div key={s}>
          <p>
            <b>{nameOf(s)}</b>
            {g.declarer === s && g.result ? (
              <small>
                {' '}
                <Both side en="played alone" de="Alleinspieler" />
              </small>
            ) : null}
          </p>
          <Hand
            cards={sortHand(g.dealt.hands[s], game)}
            size="clamp(44px, 13cqw, 60px)"
            align="left"
          />
        </div>
      ))}
      <div class="pl-skats">
        <div>
          <p>
            <b lang="de">Skat</b>
          </p>
          <Hand cards={sortHand(g.dealt.skat, game)} size="clamp(44px, 13cqw, 60px)" align="left" />
        </div>
        {put && (
          <div>
            <p>
              <b>
                <Both side en="Put away" de="gedrückt" />
              </b>
            </p>
            <Hand cards={sortHand(put, game)} size="clamp(44px, 13cqw, 60px)" align="left" />
          </div>
        )}
      </div>
    </div>
  )
}

/** To refuse a number is one thing, to leave the next one unsaid another: only the first counts as "passed at 18". */
function passText(g: GameState): string {
  const { value, turn, listener, history } = g.bidding
  if (!value) return 'You passed'
  if (turn === listener) return `You passed at ${value}`
  const holder = history.findLast((e) => e.seat !== 0 && e.kind !== 'pass')
  return holder ? `You passed, ${nameOf(holder.seat)} had ${value}` : `You passed after ${value}`
}

/** Word, declaration or card in a few words, for the list of decisions before the first trick. */
function moveText(m: Move, g: GameState): VNodeChild {
  const a = m.action
  switch (a.type) {
    case 'bid': {
      return `You said ${a.value}`
    }
    case 'hold': {
      return `You said yes to ${g.bidding.value}`
    }
    case 'pass': {
      return passText(g)
    }
    case 'pickup': {
      return 'You picked up the skat'
    }
    case 'declare': {
      return a.discard ? (
        <>
          You played {gameEn(a.contract)} and put away <CardRef c={a.discard[0]} />{' '}
          <CardRef c={a.discard[1]} />
        </>
      ) : (
        `You played ${gameEn(a.contract)}`
      )
    }
    case 'push': {
      return (
        <>
          You handed on <CardRef c={a.cards[0]} /> <CardRef c={a.cards[1]} />
        </>
      )
    }
    case 'shove': {
      return 'You handed the skat on unseen'
    }
    case 'kontra': {
      return 'You said Kontra'
    }
    case 're': {
      return 'You answered Re'
    }
    case 'concede': {
      return 'You gave up'
    }
    default: {
      return ''
    }
  }
}

const TrickList = component(
  (props: {
    g: GameState
    d: Deal
    open: number | null
    onOpen: (id: number | null) => void
    detail: (m: Move) => VNodeChild
  }) =>
    () => {
      const { g, d, open, onOpen, detail } = props
      const start = d.base.tricks.length
      return (
        <ol class="pl-tricks num" start={1}>
          {g.tricks.map((t, i) => {
            const at = (s: Seat): Card => t.cards[(s - t.leader + 3) % 3]!
            const m =
              d.moves.find((x) => x.action.type === 'play' && x.action.card === at(0)) ?? null
            const mine = g.ramsch
              ? t.winner === 0
              : (t.winner === g.declarer) === (g.declarer === 0)
            const on = open === m?.id
            return (
              <li key={i} class={on ? 'on' : ''}>
                <button
                  type="button"
                  class="pl-trickrow"
                  disabled={!m}
                  aria-expanded={on}
                  aria-label={`Trick ${i + 1}, ${m?.review ? wordFor(m.review) : i < start ? 'before the puzzle' : 'not judged'}`}
                  onClick={() => m && onOpen(on ? null : m.id)}
                >
                  <span class="n">{i + 1}</span>
                  {([1, 2, 0] as Seat[]).map((s) => (
                    <span
                      key={s}
                      class={`c on-card${s === t.leader ? ' lead' : ''}${s === t.winner ? ' took' : ''}`}
                    >
                      <CardRef c={at(s)} />
                    </span>
                  ))}
                  <span class={`p ${mine ? 'ours' : 'theirs'}`}>{t.points}</span>
                  <Dot r={m?.review ?? null} />
                </button>
                {on && m && detail(m)}
              </li>
            )
          })}
        </ol>
      )
    },
  ['g', 'd', 'open', 'onOpen', 'detail'],
)

/** What the coach has said about these decisions. */
const judged = (moves: readonly Move[]): MoveReview[] =>
  moves.map((m) => m.review).filter((r): r is MoveReview => r !== null)

const some = (n: number, one: string, many = one): string[] =>
  n > 0 ? [`${n} ${n === 1 ? one : many}`] : []

/** "8 good, 1 slip and 1 mistake", or nothing as long as the coach has judged no card. */
export function sumOf(plays: readonly Move[]): string {
  const { good, wasteful, slip, mistake } = summarize(judged(plays)).counts
  return list([
    ...some(good, 'good'),
    ...some(wasteful, 'wasteful'),
    ...some(slip, 'slip', 'slips'),
    ...some(mistake, 'mistake', 'mistakes'),
  ])
}

/** The first card that was clearly wrong. */
export const firstMistake = (plays: readonly Move[]): Move | undefined =>
  plays.find((m) => m.review && TONE[m.review.verdict] === 'bad')

/** The learner's own habits that showed in this deal, with the way to the lesson. */
function Habits({ d }: { d: Deal }) {
  const p = progress()
  const opened = LEVELS.filter((l) => l.n === 1 || reached(l.id, p)).map((l) => l.id)
  const { habits } = summarize(judged(d.moves), opened)
  if (habits.length > 0)
    return (
      <Scope class="pl-habits">
        <h3>
          <Both
            side
            en={habits.length === 1 ? 'One thing to work on' : 'Two things to work on'}
            de="daran arbeiten"
          />
        </h3>
        {habits.map((h) => (
          <p key={h.id}>
            {rich(h.rule)} <a href={`#train-${h.level}`}>Practice in level {level(h.level).n}</a>
          </p>
        ))}
      </Scope>
    )
  // Something went wrong, but the reason belongs to a lesson still to come: name it, and leave it at that.
  const later = summarize(judged(d.moves)).habits[0]
  if (!later) return null
  return (
    <Scope class="pl-habits">
      <h3>
        <Both side en="Something for later" de="für später" />
      </h3>
      <p>
        {rich(later.rule)} That is the subject of level {level(later.level).n}.
      </p>
    </Scope>
  )
}

const MARKS = [
  ['good', 'good', 'gut'],
  ['waste', 'wasteful', 'verschenkt'],
  ['soso', 'a slip', 'ungenau'],
  ['bad', 'a mistake', 'Fehler'],
] as const

function howToRead(plays: readonly Move[]): string {
  const waiting = plays.filter((m) => !m.advice).length
  if (waiting > 0)
    return `The coach is still looking at ${waiting === plays.length ? 'them' : waiting}.`
  return firstMistake(plays)
    ? 'Tap a trick to see what was better and why.'
    : 'Tap a trick to see why.'
}

interface Opened {
  open: number | null
  onOpen: (id: number | null) => void
  detail: (m: Move) => VNodeChild
}

const YourCards = component(
  (props: { g: GameState; d: Deal; plays: readonly Move[] } & Opened) => () => {
    const { g, d, plays, ...opened } = props
    const sum = sumOf(plays)
    return (
      <section>
        <h2>
          <Both side en="Your cards" de="deine Karten" />
        </h2>
        <p>
          {sum && `${sum} out of ${plays.length}. `}
          {howToRead(plays)}
        </p>
        <Habits d={d} />
        <div class="pl-trickhead" aria-hidden="true">
          <span class="n" />
          <span>{PEOPLE[1].name}</span>
          <span>{PEOPLE[2].name}</span>
          <span>You</span>
          <span class="p">
            <Both en="pts" de="Augen" />
          </span>
        </div>
        <TrickList g={g} d={d} {...opened} />
        <Scope as="p" class="pl-small">
          Underlined: led. Framed: took the trick. The mark is what the coach thinks of your card:
        </Scope>
        <p class="pl-small pl-marks" aria-hidden="true">
          {MARKS.map(([mark, en, de]) => (
            <span key={mark}>
              <span class={`pl-dot ${mark}`} />
              <Both side en={en} de={de} />
            </span>
          ))}
        </p>
      </section>
    )
  },
  ['g', 'd', 'plays', 'open', 'onOpen', 'detail'],
)

/** Bids, the skat and the game that was named. */
const FirstWords = component(
  (props: { d: Deal; moves: readonly Move[] } & Opened) => () => {
    const { d, moves, open, onOpen, detail } = props
    return (
      <section>
        <h2>
          <Both side en="Before the first card" de="vor der ersten Karte" />
        </h2>
        <ol class="pl-tricks pl-words">
          {moves.map((m) => (
            <li key={m.id} class={open === m.id ? 'on' : ''}>
              <button
                type="button"
                class="pl-trickrow"
                aria-expanded={open === m.id}
                onClick={() => onOpen(open === m.id ? null : m.id)}
              >
                <span class="w">{moveText(m, positionBefore(d, m))}</span>
                <Dot r={m.review} />
              </button>
              {open === m.id && detail(m)}
            </li>
          ))}
        </ol>
      </section>
    )
  },
  ['d', 'moves', 'open', 'onOpen', 'detail'],
)

export const Review = component(
  (props: { table: Table; ai: Ai; g: GameState; d: Deal }) => {
    const open = shallowRef<number | null>(null)
    return () => {
      const { table, ai, g, d } = props
      const plays = d.moves.filter((m) => m.action.type === 'play')
      // Giving up stands on the mat already.
      const words = d.moves.filter((m) => m.action.type !== 'play' && m.action.type !== 'concede')
      const opened: Opened = {
        open: open.value,
        onOpen: (next) => {
          open.value = next
        },
        detail: (m) => <MoveDetail d={d} m={m} ai={ai} onReplay={() => table.rewind(m.id)} />,
      }
      return (
        <>
          {plays.length > 0 && <YourCards g={g} d={d} plays={plays} {...opened} />}
          <MissedChance d={d} g={g} />
          {words.length > 0 && <FirstWords d={d} moves={words} {...opened} />}
          <section>
            <h2>
              <Both side en="Who had what" de="wer was hatte" />
            </h2>
            <AllHands g={g} />
          </section>
          {d.heard.length > 0 && (
            <section>
              <h2>
                <Both side en="Heard at the table" de="am Tisch gehört" />
              </h2>
              {d.heard.map((h) => (
                <SayingLine key={h.id} id={h.id} />
              ))}
            </section>
          )}
        </>
      )
    }
  },
  ['table', 'ai', 'g', 'd'],
)
