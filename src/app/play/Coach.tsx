/** The coach's panel: what to have in mind, then, on request, the recommendation with reasons, thoughts and bars. */
import { computed, shallowRef, type VNodeChild } from 'vue'

import type { BidAdvice, DeclareAdvice, KontraAdvice } from '../../ai/types.ts'
import {
  type CoachNote,
  explainBid,
  explainDeclare,
  explainKontra,
  explainPlay,
  explainPush,
  explainSkat,
  situation,
} from '../../coach/index.ts'
import { isSaying, saying } from '../../content/sayings.ts'
import {
  type Action,
  type Card,
  cap,
  cardNameDe,
  cardText,
  type Game,
  type GameState,
  GRAND,
  isJack,
  legalBidActions,
  NULL,
  RAMSCH,
  sortHand,
  viewOf,
} from '../../engine/index.ts'
import { Both } from '../../ui/both.tsx'
import { component, type Slotted } from '../../ui/component.ts'
import { useFocusOn } from '../../ui/focus.ts'
import { glossed } from '../../ui/gloss.tsx'
import { rich } from '../../ui/rich.tsx'
import { SpeakButton } from '../../ui/speak.tsx'
import { isWide } from '../../ui/wide.ts'
import { Ask } from '../ask.tsx'
import { describeBidding, describeDeclaring, describePosition } from '../describe.ts'
import { progress } from '../progress.ts'
import { Icon } from './icons.tsx'
import { NAMES } from './people.ts'
import { stake } from './review.ts'
import { type Advice, adviceAction } from './state.ts'
import { callDe, gameDe, gameEn, gameLabel, pct } from './words.ts'

export interface BarRow {
  key: string
  label: VNodeChild
  /** 0..1 */
  win: number
  note?: string
  mark?: 'best' | 'yours' | undefined
}

/** Horizontal bars of win chances. The number is written out, the color only repeats it. */
export function Bars({ rows, label }: { rows: readonly BarRow[]; label: string }) {
  return (
    <ul class="pl-bars num" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key} class={r.mark ?? ''}>
          <span class="pl-barname">{r.label}</span>
          <span class="pl-bartrack" aria-hidden="true">
            <span style={{ width: `${Math.max(1, r.win * 100)}%` }} />
          </span>
          <b>{pct(r.win)}</b>
          {r.note && <small>{rich(r.note)}</small>}
        </li>
      ))}
    </ul>
  )
}

const cards = (list: readonly Card[], game: Game): string =>
  sortHand(list, game)
    .map((c) => cardText(c))
    .join(' ')

export function playRows(advice: Extract<Advice, { kind: 'play' }>, yours?: Card): BarRow[] {
  return advice.data.options.map((o, i) => ({
    key: String(o.card),
    label: rich(cardText(o.card)),
    // The cards are compared with the open count, but what stands beside them is a forecast.
    win: o.chance ?? o.win,
    ...(o.card === yours ? { note: 'your card' } : {}),
    mark: i === 0 ? 'best' : o.card === yours ? 'yours' : undefined,
  }))
}

const declareRows = (d: DeclareAdvice): BarRow[] =>
  d.options.slice(0, 5).map((o, i) => ({
    key: `${i}`,
    label: rich(`${gameLabel(o.contract.game)}${o.contract.ouvert ? ' open' : ''}`),
    win: o.win,
    note: o.discard ? `put away ${cards(o.discard, o.contract.game)}` : 'hand',
    mark: i === 0 ? 'best' : undefined,
  }))

/** A game the coach would rather play without the skat, below the games with it. */
const handRow = ({ game, win, value }: NonNullable<BidAdvice['hand']>): BarRow => ({
  key: 'hand',
  label: rich(`${gameLabel(game)}, hand`),
  win,
  note: `worth ${value}`,
})

interface Chances {
  rows: BarRow[]
  title: string
  /** The title in German, as short as a label. */
  de: string
  small: string
}

export function rowsFor(g: GameState, advice: Advice): Chances {
  switch (advice.kind) {
    case 'bid': {
      return {
        rows: [
          ...[...advice.data.games]
            .toSorted((a, b) => b.win - a.win)
            .slice(0, 6)
            .map((o) => ({
              key: String(o.game),
              label: rich(gameLabel(o.game)),
              win: o.win,
              note: `worth ${o.value}`,
            })),
          ...(advice.data.hand ? [handRow(advice.data.hand)] : []),
        ],
        title: 'Chance to win each game',
        de: 'Gewinnchancen',
        small: 'Averaged over the two cards that could lie in the skat.',
      }
    }
    case 'skat': {
      return {
        rows: advice.data.hand
          ? [
              {
                key: 'hand',
                label: gameEn(advice.data.hand.contract),
                win: advice.data.hand.win,
                note: `worth ${advice.data.hand.value}`,
              },
            ]
          : [],
        title: 'Chance to win without the skat',
        de: 'Gewinnchance aus der Hand',
        small: '',
      }
    }
    case 'declare': {
      return {
        rows: declareRows(advice.data),
        title: 'Chance to win with each choice',
        de: 'Gewinnchancen',
        small: '',
      }
    }
    case 'push': {
      return {
        rows: advice.data.options.slice(0, 5).map((o, i) => ({
          key: `${i}`,
          label: rich(cards(o.cards, RAMSCH)),
          win: o.win,
          mark: i === 0 ? 'best' : undefined,
        })),
        title: 'Chance that somebody else pays, by what you hand on',
        de: 'Wie oft ein anderer zahlt',
        small: '',
      }
    }
    case 'kontra': {
      return {
        rows: [
          { key: 'win', label: 'The declarer wins', win: advice.data.declarerWins },
          {
            key: 'even',
            label: 'Even point',
            win: advice.data.even,
            note: 'a lost game counts double',
          },
        ],
        title: 'Does doubling pay?',
        de: 'Lohnt es sich?',
        small: advice.data.samples ? counted(advice.data.samples) : measuredOn(g),
      }
    }
    case 'play': {
      const rows = playRows(advice)
      const tie = rows.some((r) => r.win > rows[0]!.win)
      return {
        rows,
        // Nobody has a side in a Ramsch.
        title: g.ramsch
          ? 'Chance that somebody else pays, card by card'
          : 'Chance that your side wins, card by card',
        de: g.ramsch ? 'Wie oft ein anderer zahlt' : 'Gewinnchancen',
        small: `${counted(advice.data.samples)}${
          tie ? ' A few in a hundred more or less is a tie: then the usual card goes first.' : ''
        }`,
      }
    }
  }
}

/**
 * Where a defender's number for Kontra comes from. Before his first card nothing is counted: it is read from deals that were
 * played out before (data/lab/kontra.json). Hand games and Grands against all four jacks were not among them.
 */
function measuredOn(g: GameState): string {
  const c = g.contract
  if (!c || c.hand || (c.game === GRAND && g.hands[0].filter(isJack).length === 4)) return ''
  return `Read from ${c.game === NULL ? 'a few hundred Nulls' : 'about 15,000 deals'} that were played out before.`
}

const counted = (samples: number): string =>
  samples
    ? `Counted over ${samples} ways the hidden cards could lie.`
    : 'Rule of thumb only, nothing was simulated.'

export function noteFor(g: GameState, advice: Advice): CoachNote | null {
  const v = viewOf(g, 0)
  try {
    if (advice.kind === 'bid') return explainBid(v, advice.data, NAMES)
    if (advice.kind === 'skat') return explainSkat(v, advice.data)
    if (advice.kind === 'declare') return explainDeclare(v, advice.data, NAMES)
    if (advice.kind === 'push') return explainPush(v, advice.data, NAMES)
    if (advice.kind === 'kontra') return explainKontra(v, advice.data, NAMES)
    return explainPlay(v, advice.data, NAMES)
  } catch {
    return null
  }
}

/** What the coach would do, as an action the learner can take over, and what it says on the button in both languages. */
export function suggestion(
  g: GameState,
  advice: Advice,
): { action: Action; label: string; de: string } | null {
  const a = adviceAction(g, advice)
  if (!a) return null
  switch (a.type) {
    case 'pass':
    case 'hold':
    case 'bid': {
      if (!legalBidActions(g.bidding).some((x) => x.type === a.type)) return null
      const n = stake(viewOf(g, 0), a)
      return {
        action: a,
        label: a.type === 'pass' ? 'Pass' : a.type === 'hold' ? `Say yes to ${n}` : `Say ${n}`,
        de: a.type === 'pass' ? 'weg' : a.type === 'hold' ? 'ja' : callDe(n),
      }
    }
    case 'pickup': {
      return { action: a, label: 'Pick up the skat', de: 'aufnehmen' }
    }
    case 'declare': {
      return {
        action: a,
        label: a.discard
          ? `${cap(gameEn(a.contract))}, put away ${cards(a.discard, a.contract.game)}`
          : `Play ${gameEn(a.contract)}`,
        de: gameDe(a.contract),
      }
    }
    case 'push': {
      return {
        action: a,
        label: `Hand on ${cards(a.cards, RAMSCH)}`,
        de: g.dealer === 0 ? 'drücken' : 'weitergeben',
      }
    }
    case 'shove': {
      return { action: a, label: 'Hand the skat on unseen', de: 'schieben' }
    }
    case 'kontra': {
      return { action: a, label: 'Say Kontra', de: 'Kontra sagen' }
    }
    case 're': {
      return { action: a, label: 'Answer Re', de: 'Re sagen' }
    }
    case 'play': {
      return { action: a, label: `Play ${cardText(a.card)}`, de: cardNameDe(a.card) }
    }
    default: {
      return null
    }
  }
}

/** A saying that fits, in German with a button to hear it. "Polite" in the settings covers the coach as well. */
export function SayingLine({ id }: { id: string }) {
  const { settings } = progress()
  const s = saying(id)
  if (s.coarse && !settings.coarse) return null
  return (
    <p class="pl-saying">
      <SpeakButton text={s.de} label={`Hear it in German: ${s.de}`} />
      <q lang="de">{s.de}</q> <span>{s.en}</span>
    </p>
  )
}

const Reasons = ({ list }: { list: CoachNote['reasons'] }) =>
  list.length > 0 ? (
    <ul class="pl-reasons">
      {list.map((r) => (
        <li key={r.id}>{rich(r.text)}</li>
      ))}
    </ul>
  ) : null

const Thoughts = ({ list }: { list: readonly string[] }) => (
  <ol>
    {list.map((t) => (
      <li key={t}>{rich(t)}</li>
    ))}
  </ol>
)

/** Headline, reasons, sayings and the chain of thoughts. */
export function Note({ note }: { note: CoachNote }) {
  const said = note.saying ?? note.reasons.find((r) => r.saying)?.saying
  return (
    <div class="pl-note">
      <p class="pl-headline">{rich(note.headline)}</p>
      <Reasons list={note.reasons} />
      {isSaying(said) && <SayingLine id={said} />}
      {note.thinking.length > 0 && (
        <div class="pl-think">
          <h3>
            <Both side en="How a player gets there" de="so denkt ein Spieler" />
          </h3>
          <Thoughts list={note.thinking} />
        </div>
      )}
    </div>
  )
}

/** What is open stays open for the next decision. On a wide screen there is room for everything. */
const unfolded: Record<string, boolean | undefined> = {}
function Fold(
  {
    id,
    title,
    de,
  }: {
    id: string
    title: string
    de?: string
  },
  { slots }: Slotted,
) {
  return glossed(
    <details
      class="pl-fold"
      open={unfolded[id] ?? isWide()}
      onToggle={(e) => {
        unfolded[id] = (e.currentTarget as HTMLDetailsElement).open
      }}
    >
      <summary>
        {de ? <Both en={title} de={de} /> : title}
        <Icon name="next" />
      </summary>
      {slots.default?.()}
    </details>,
  )
}

/** The numbers behind an answer. */
const Odds = ({ of, id }: { of: Chances | null; id: string }) =>
  of && of.rows.length > 0 ? (
    <Fold id={id} title={of.title} de={of.de}>
      <Bars rows={of.rows} label={of.title} />
      {of.small && <p class="pl-small">{of.small}</p>}
    </Fold>
  ) : null

/** The answer on one screen: what to do and the main reason. The thoughts behind it unfold. */
function Answer({ note }: { note: CoachNote }) {
  const said = note.saying ?? note.reasons.find((r) => r.saying)?.saying
  const rest = note.reasons.slice(1)
  return (
    <div class="pl-note">
      <p class="pl-headline">{rich(note.headline)}</p>
      <Reasons list={note.reasons.slice(0, 1)} />
      {isSaying(said) && <SayingLine id={said} />}
      {note.thinking.length > 0 || rest.length > 0 ? (
        <Fold id="thinking" title="How a player gets there" de="so denkt ein Spieler">
          <Thoughts list={note.thinking} />
          <Reasons list={rest} />
        </Fold>
      ) : null}
    </div>
  )
}

/** Facts for a free question, from the learner's chair only and with the names used at this table. */
export function factsFor(g: GameState, advice: Advice | null): string {
  const v = viewOf(g, 0)
  if (advice?.kind === 'bid' || advice?.kind === 'declare') {
    return advice.kind === 'bid'
      ? describeBidding(v, advice.data, NAMES)
      : describeDeclaring(v, advice.data, NAMES)
  }
  const text = describePosition(v, advice?.kind === 'play' ? advice.data : null, NAMES)
  if (advice?.kind === 'skat')
    return `${text}\nYou won the auction for ${g.bid} and decide between picking up the skat and a hand game.`
  if (advice?.kind === 'kontra')
    return `${text}\nYou decide whether to say ${g.declarer === 0 ? 'Re' : 'Kontra'}. Estimated chance that the declarer wins: ${pct(advice.data.declarerWins)}, even point ${pct(advice.data.even)}.`
  if (advice?.kind === 'push')
    return `${text}\nBefore a Schieberamsch you ${g.skat.length > 0 ? 'may look at the skat or hand it on unseen' : 'have picked up the skat and hand on two cards, no jacks'}.`
  return text
}

export const QUESTIONS: Record<Advice['kind'], string[]> = {
  bid: [
    'Why not one step higher?',
    'What does this hand lack?',
    'What do the bids of the others tell me?',
  ],
  skat: ['When is a hand game right?', 'What am I hoping to find in the skat?'],
  declare: ['Why these two cards?', 'What is the plan for 61?', 'Why not another suit?'],
  push: [
    'Why these two cards?',
    'What is dangerous in my hand?',
    'When is it right to hand the skat on unseen?',
  ],
  kontra: [
    'How sure do I have to be?',
    'What does the word give away?',
    'Which tricks can I count on?',
  ],
  play: [
    'Why is that the best card?',
    'What can I know about the other hands?',
    'What would a club player think here?',
  ],
}

/** What there is to decide in each phase. */
const KIND_OF: Record<GameState['phase'], Advice['kind']> = {
  bidding: 'bid',
  push: 'push',
  skat: 'skat',
  declare: 'declare',
  play: 'play',
  done: 'play',
}

/**
 * As long as the learner may say Kontra, that is the first question: with the card the chance is gone. Null while there is
 * nothing to decide before the card.
 */
const kontraFirst = (advice: Advice | null, doubling: KontraAdvice | null): Advice | null =>
  doubling && advice?.kind === 'play' ? { kind: 'kontra', data: doubling } : null

export const CoachBody = component(
  (props: {
    g: GameState
    /** The game the learner has picked while naming it: in a Null other things count. */
    game?: Game | null
    /** Changes with every decision; a conversation about one position does not carry over to the next. */
    position: string
    advice: Advice | null
    /** The opinion on Kontra, as long as the learner may say it beside playing a card. */
    doubling?: KontraAdvice | null
    open: boolean
    onOpen: () => void
  }) => {
    const facts = computed(() => {
      try {
        return situation(viewOf(props.g, 0), NAMES, props.game ?? null)
      } catch {
        return []
      }
    })
    const note = computed(() => props.advice && noteFor(props.g, props.advice))
    const kontra = computed(() => kontraFirst(props.advice, props.doubling ?? null))
    const onKontra = computed(() => kontra.value && noteFor(props.g, kontra.value))
    const answer = useFocusOn<HTMLDivElement>(
      () => props.open,
      () => props.open,
    )
    return () => {
      const { g, position, advice, open, onOpen } = props
      const kind = advice?.kind ?? KIND_OF[g.phase]
      return (
        <div class="pl-coach">
          {facts.value.length > 0 && (
            <section>
              <h3>
                <Both side en="Have this in mind" de="im Kopf behalten" />
              </h3>
              <ul class="pl-facts">
                {facts.value.map((f) => (
                  <li key={f}>{rich(f)}</li>
                ))}
              </ul>
            </section>
          )}
          {!open ? (
            <button type="button" class="btn primary pl-reveal" onClick={onOpen}>
              {kind === 'play' && !kontra.value ? (
                <Both side en="Show me the card" de="zeig mir die Karte" />
              ) : (
                <Both side en="Show me the answer" de="zeig mir die Antwort" />
              )}
            </button>
          ) : (
            // One element from the moment the button goes until the answer is there, or nobody would hear the change.
            <div class="pl-answer" aria-live="polite" ref={answer} tabindex={-1}>
              {advice && note.value ? (
                <>
                  {kontra.value && onKontra.value && (
                    <>
                      <section class="pl-first">
                        <h3>
                          <Both side en="First: Kontra or not?" de="erst einmal: Kontra?" />
                        </h3>
                        <Answer note={onKontra.value} />
                        <Odds id="doubling" of={rowsFor(g, kontra.value)} />
                      </section>
                      <h3>
                        <Both side en="Then the card" de="danach die Karte" />
                      </h3>
                    </>
                  )}
                  <Answer note={note.value} />
                  <Odds id="odds" of={rowsFor(g, advice)} />
                </>
              ) : (
                <p class="pl-wait">The coach is still counting.</p>
              )}
            </div>
          )}
          <Ask key={position} facts={() => factsFor(g, advice)} suggestions={QUESTIONS[kind]} />
        </div>
      )
    }
  },
  ['g', 'game', 'position', 'advice', 'doubling', 'open', 'onOpen'],
)

/** Keeps "show the answer" open only for the position it was asked in. */
export function useReveal(key: () => string): [isOpen: () => boolean, open: () => void] {
  const at = shallowRef<string | null>(null)
  return [
    () => at.value === key(),
    () => {
      at.value = key()
    },
  ]
}

/** Does what the coach would do. */
export const TakeOver = component(
  (props: {
    g: GameState
    advice: Advice
    doubling: KontraAdvice | null
    onAct: (a: Action) => void
  }) =>
    () => {
      const { g, advice, doubling, onAct } = props
      const kontra = kontraFirst(advice, doubling)
      const x = (kontra && suggestion(g, kontra)) ?? suggestion(g, advice)
      return x ? (
        <button type="button" class="btn primary" onClick={() => onAct(x.action)}>
          <Both side en={rich(x.label)} de={x.de} />
        </button>
      ) : null
    },
  ['g', 'advice', 'doubling', 'onAct'],
)
