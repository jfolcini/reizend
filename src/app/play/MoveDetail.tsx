import { useEffect, useMemo, useState } from 'preact/hooks'

import type { Ai, OpenValue } from '../../ai/types.ts'
import type { MoveReview } from '../../coach/index.ts'
import { isSaying } from '../../content/sayings.ts'
import {
  type Action,
  type Card,
  cardText,
  type GameState,
  NULL,
  type Seat,
  sortHand,
  toAct,
} from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { CardRef } from '../../ui/cards.tsx'
import { Scope } from '../../ui/gloss.tsx'
import { rich } from '../../ui/rich.tsx'
import { Ask } from '../ask.tsx'
import { Verdict } from './Board.tsx'
import {
  Bars,
  factsFor,
  Note,
  noteFor,
  playRows,
  QUESTIONS,
  rowsFor,
  SayingLine,
} from './Coach.tsx'
import { TONE } from './Dot.tsx'
import { Face } from './Face.tsx'
import { nameOf } from './people.ts'
import { missedChance, wordFor } from './review.ts'
import { type Advice, type Deal, declarerGoal, type Move, replayLog } from './state.ts'
import { gameEn } from './words.ts'

/** With all cards open and nobody erring: what each card would have led to. */
function OpenCards({ g, ai, played }: { g: GameState; ai: Ai; played: Card | null }) {
  const [values, setValues] = useState<OpenValue[] | null | 'none'>(null)
  useEffect(() => {
    let live = true
    setValues(null)
    ai.openValues(g).then(
      (v) => live && setValues(v.length > 0 ? v : 'none'),
      () => live && setValues('none'),
    )
    return () => {
      live = false
    }
  }, [g, ai])
  if (values === 'none') return null
  const me = g.declarer === 0
  const isNull = g.contract!.game === NULL
  const goal = declarerGoal(g)
  const groups = new Map<number, Card[]>()
  if (values)
    for (const v of values)
      groups.set(v.declarerPoints, [...(groups.get(v.declarerPoints) ?? []), v.card])
  const sorted = [...groups].toSorted((a, b) => (me ? b[0] - a[0] : a[0] - b[0]))
  return (
    <section class="pl-open">
      <h3>
        <Both side en="With open cards" de="mit offenen Karten" />
      </h3>
      {values === null ? (
        <p class="pl-small">
          <Both side en="Counting …" de="rechnet …" />
        </p>
      ) : (
        <ul class="num">
          {sorted.map(([p, cs]) => {
            const mine = isNull ? 0 : me ? p : 120 - p
            const made = isNull ? p === 0 : goal !== null && p >= goal
            return (
              <li key={p}>
                <b>{isNull ? (p === 0 ? 'Null holds' : 'Null breaks') : mine}</b>
                <span>
                  {sortHand(cs, g.contract!.game).map((c) => (
                    <span key={c} class={c === played ? 'yours' : ''}>
                      <CardRef c={c} />{' '}
                    </span>
                  ))}
                </span>
                {(isNull || goal !== null) && <small>{made === me ? 'wins' : 'loses'}</small>}
              </li>
            )
          })}
        </ul>
      )}
      <p class="pl-small">
        {isNull ? 'What each card leads to' : 'Points for your side after each card'}, if everybody
        saw all hands and nobody erred. You could not know this; it shows what was possible.
      </p>
    </section>
  )
}

const bare = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}♦♥♠♣]+/gu, ' ')
    .trim()

/** Cards that have left the hand with this decision: into the skat, or on to the next player. */
function givenAway(a: Action): readonly Card[] {
  if (a.type === 'push') return a.cards
  return a.type === 'declare' ? (a.discard ?? []) : []
}

const DID = {
  push: <Both side en="you handed on" de="weitergegeben" />,
  declare: <Both side en="you put away" de="gedrückt" />,
  play: <Both side en="you played" de="gespielt" />,
}

/** The hand as it was, with the cards of the decision marked. */
function Before({ g, a, better }: { g: GameState; a: Action; better: Card | null }) {
  const game = g.contract?.game ?? 4
  const away = givenAway(a)
  const yours = a.type === 'play' ? [a.card] : away
  const mark = (c: Card): string => {
    if (yours.includes(c)) return 'yours'
    return c === better ? 'better' : ''
  }
  return (
    <div class="pl-before">
      {g.trick.length > 0 && (
        <div class="pl-ontable">
          {g.trick.map((c, i) => (
            <figure key={c}>
              <span class="card">
                <Face c={c} />
              </span>
              <figcaption>
                {nameOf(((g.leader + i) % 3) as Seat)}
                {i === 0 ? ' led' : ''}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <div class="pl-row marked" style={{ '--n': Math.max(2, g.hands[0].length) }}>
        {sortHand(g.hands[0], game).map((c) => (
          <span key={c} class={`card ${mark(c)}`}>
            <Face c={c} />
          </span>
        ))}
      </div>
      {(better !== null || yours.length > 0) && (
        <p class="pl-legend">
          {yours.length > 0 && <span class="yours">{DID[a.type as keyof typeof DID]}</span>}
          {better !== null && (
            <span class="better">
              <Both side en="better" de="besser" />
            </span>
          )}
        </p>
      )}
    </div>
  )
}

/** The verdict and the reasons for it. */
function Judged({ r }: { r: MoveReview | null }) {
  if (!r) return <p class="pl-small">The coach has not judged this one.</p>
  // The verdict often quotes its first reason; once is enough.
  const reasons = r.reasons.filter((x) => !bare(r.text).includes(bare(x.text)))
  const said = r.saying ?? r.reasons.find((x) => x.saying)?.saying
  return (
    <>
      <p class={`pl-verdict ${TONE[r.verdict]}`}>
        <Verdict r={r} both /> {rich(r.text)}
      </p>
      {reasons.length > 0 && (
        <ul class="pl-reasons">
          {reasons.map((x) => (
            <li key={x.id}>{rich(x.text)}</li>
          ))}
        </ul>
      )}
      {isSaying(said) && <SayingLine id={said} />}
    </>
  )
}

/** What each of the choices would have been worth. */
function Chances({
  g,
  advice,
  played,
}: {
  g: GameState
  advice: Advice
  played: Card | undefined
}) {
  const { title, de, small, rows } = rowsFor(g, advice)
  const all = advice.kind === 'play' ? playRows(advice, played) : rows
  if (all.length < 2) return null
  return (
    <section class="pl-chances">
      <h3>
        <Both side en={title} de={de} />
      </h3>
      <Bars rows={all} label={title} />
      {small && <p class="pl-small">{small}</p>}
    </section>
  )
}

/** The coach's word on a Kontra or a Re that the learner did not say, if it would have paid. */
export function MissedChance({ d, g }: { d: Deal; g: GameState }) {
  const review = useMemo(() => missedChance(d, g), [d, g])
  if (!review) return null
  return (
    <section>
      <h2>{g.declarer === 0 ? 'Re' : 'Kontra'}</h2>
      <p class={`pl-verdict ${TONE[review.verdict]}`}>
        <Verdict r={review} both /> {rich(review.text)}
      </p>
      {review.reasons.length > 0 && (
        <ul class="pl-reasons">
          {review.reasons.map((x) => (
            <li key={x.id}>{rich(x.text)}</li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function MoveDetail({
  d,
  m,
  ai,
  onReplay,
}: {
  d: Deal
  m: Move
  /** Only after the deal: solves the position with all cards open. */
  ai?: Ai | undefined
  onReplay?: (() => void) | undefined
}) {
  const { review: r, action: a, advice } = m
  // Verdicts that arrive later change the deal, but not this position: it is solved once.
  const { base, log } = d
  const { at } = m
  const g = useMemo(() => replayLog(base, log.slice(0, at)), [base, log, at])
  const note = useMemo(() => advice && noteFor(g, advice), [g, advice])
  const played = a.type === 'play' ? a.card : null
  const better = r?.better !== undefined && r.better !== played ? r.better : null
  return (
    <Scope class="pl-detail">
      <Before g={g} a={a} better={better} />
      <Judged r={r} />
      {note && (
        <details class="pl-more">
          <summary>
            <Both en="What the coach would have thought" de="so hätte der Trainer gedacht" />
          </summary>
          <Note note={note} />
        </details>
      )}
      {advice && <Chances g={g} advice={advice} played={played ?? undefined} />}
      {ai && played !== null && g.phase === 'play' && toAct(g) === 0 && (
        <OpenCards g={g} ai={ai} played={played} />
      )}
      {onReplay && (
        <button type="button" class="btn" onClick={onReplay}>
          <Both side en="Go back here and play on" de="ab hier weiterspielen" />
        </button>
      )}
      <Ask
        key={`${d.base.seed}/${m.id}`}
        facts={() => {
          const verdict = r ? ` The coach's verdict: ${wordFor(r)}. ${r.text}` : ''
          return `${factsFor(g, advice)}\n${whatHappened(a)}${verdict}`
        }}
        suggestions={
          a.type === 'play'
            ? [
                'Why was my card worse?',
                'What could I know about the other hands?',
                'What would a club player think here?',
              ]
            : QUESTIONS[advice?.kind ?? 'bid']
        }
      />
    </Scope>
  )
}

/** The learner's decision for a question to Claude. */
function whatHappened(a: Action): string {
  const cards = (all: readonly Card[]): string => all.map((c) => cardText(c)).join(' ')
  switch (a.type) {
    case 'play': {
      return `The learner played ${cardText(a.card)}.`
    }
    case 'declare': {
      return `The learner announced ${gameEn(a.contract)}${a.discard ? ` and put away ${cards(a.discard)}` : ''}.`
    }
    case 'push': {
      return `The learner handed on ${cards(a.cards)}.`
    }
    case 'bid': {
      return `The learner said ${a.value}.`
    }
    default: {
      return `The learner's word: ${a.type}.`
    }
  }
}
