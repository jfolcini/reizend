/** Sit in all three chairs of an auction. The others answer in German; every word stays on the table as in a script. */
import { shallowRef } from 'vue'

import { SEAT_NAME } from '../../content/labels.ts'
import {
  applyBid,
  type BidAction,
  type BidEvent,
  type BidState,
  cap,
  type Game,
  legalBidActions,
  minimumCall,
  nextBid,
  parseCards,
  positionOf,
  type Seat,
  sortHand,
  spokenBid,
  startBidding,
} from '../../engine/index.ts'
import { Both, Label } from '../both.tsx'
import { Hand } from '../cards.tsx'
import { component } from '../component.ts'
import { glossed } from '../gloss.tsx'
import { rich } from '../rich.tsx'
import { SpeakButton, useSpeech } from '../speak.tsx'

export type Chair = 'forehand' | 'middlehand' | 'rearhand'
/** You are always seat 0; the chair decides who dealt. */
export const DEALER: Record<Chair, Seat> = { forehand: 2, middlehand: 1, rearhand: 0 }
const CHAIRS = [
  ['forehand', 'Forehand'],
  ['middlehand', 'Middlehand'],
  ['rearhand', 'Rearhand'],
] as const
const CHAIR_DE: Record<Chair, string> = {
  forehand: 'Vorhand',
  middlehand: 'Mittelhand',
  rearhand: 'Hinterhand',
}
/** Exchanges in sight on a phone; the style sheet hides the ones before. */
const SHOWN = 3

export interface AuctionSet {
  id: string
  label: string
  de: string
  hand: string
  game: Game
  limit: number
  /** "Spades with one: 22." */
  plan: string
  /** Limits and hidden plans of the other two, per chair you sit in: [left, right]. */
  others: Record<Chair, [{ limit: number; plan: string }, { limit: number; plan: string }]>
  /** What this auction shows if you go exactly to your limit. */
  lesson: Record<Chair, string>
}

const hearts20 = { limit: 20, plan: 'hearts without one, 20' }
const nothing = { limit: 0, plan: 'nothing to play' }
const diamonds36 = { limit: 36, plan: 'diamonds without three, 36' }
const null23 = { limit: 23, plan: 'a Null, 23' }

export const AUCTIONS: readonly AuctionSet[] = [
  {
    id: 'spades',
    label: 'Spades, 22',
    de: 'Pik, 22',
    hand: 'CJ HJ SA SK S9 S8 HA H7 C10 C8',
    game: 2,
    limit: 22,
    plan: 'Spades with one, two steps: your limit is **22**.',
    others: {
      forehand: [hearts20, nothing],
      middlehand: [nothing, hearts20],
      rearhand: [hearts20, nothing],
    },
    lesson: {
      forehand:
        'You never had to name a number. Left climbed until he ran out, and you got the game for 20.',
      middlehand:
        'You had to do the climbing yourself and spent your last number, 22, to shake him off.',
      rearhand:
        'Right was gone before you opened your mouth, so only one opponent was left. But he was listening, and rearhand has to call every number himself.',
    },
  },
  {
    id: 'clubs',
    label: 'Clubs, 36',
    de: 'Kreuz, 36',
    hand: 'CJ SJ CA C10 CQ C8 HA H8 S9 D7',
    game: 3,
    limit: 36,
    plan: 'Clubs with two, three steps: your limit is **36**.',
    others: {
      forehand: [diamonds36, null23],
      middlehand: [null23, diamonds36],
      rearhand: [diamonds36, null23],
    },
    lesson: {
      forehand:
        'Left had the same limit as you, 36. He would have needed 40 to beat you; you only had to say yes. In a tie the listener wins.',
      middlehand:
        'Same cards, other chair. Right had 36 as well, and this time he was the one who only had to say yes.',
      rearhand:
        'Rearhand always has to call, so he loses every tie. Left had 36 too and said yes to the end.',
    },
  },
]

/** Lets the other two speak until it is your turn or the auction is over. */
export function advance(
  b: BidState,
  limits: readonly [number, number, number],
  dealer: Seat,
): BidState {
  let s = b
  while (s.stage !== 'done' && s.turn !== 0) {
    const limit = limits[s.turn]
    let a: BidAction = { type: 'pass' }
    if (s.stage === 'fore-alone') {
      if (limit >= 18) a = { type: 'bid', value: 18 }
    } else if (s.turn === s.listener) {
      if (limit >= s.value) a = { type: 'hold' }
    } else {
      const next = minimumCall(s)
      if (next !== null && next <= limit) a = { type: 'bid', value: next }
    }
    s = applyBid(s, a, dealer)
  }
  return s
}

/** One line of the script: a number and its answer, or a lone "weg". */
export function exchanges(history: readonly BidEvent[]): BidEvent[][] {
  const rows: BidEvent[][] = []
  for (const e of history) {
    const last = rows.at(-1)
    if (
      last?.length === 1 &&
      last[0]!.kind === 'bid' &&
      e.kind !== 'bid' &&
      last[0]!.seat !== e.seat
    )
      last.push(e)
    else rows.push([e])
  }
  return rows
}

const wordFor = (e: Pick<BidEvent, 'kind' | 'value'>): [string, string] =>
  e.kind === 'bid'
    ? [cap(spokenBid(e.value)), String(e.value)]
    : e.kind === 'hold'
      ? ['Ja', 'yes']
      : ['Weg', 'pass']

/** Did you say "weg" while the next number was still within your limit? */
export function gaveUpEarly(history: readonly BidEvent[], limit: number): boolean {
  const i = history.findIndex((e) => e.seat === 0 && e.kind === 'pass')
  if (i < 0) return false
  const before = history[i - 1]
  const asked = before?.kind === 'bid' ? before.value : (nextBid(history[i]!.value) ?? 999)
  return Math.max(18, asked) <= limit
}

export function verdict(b: BidState, set: AuctionSet, chair: Chair): string {
  const mine = b.history.filter((e) => e.seat === 0 && e.kind !== 'pass')
  const top = Math.max(0, ...mine.map((e) => e.value))
  if (b.winner === null) return 'Nobody wanted it. The cards go back and the next player deals.'
  if (b.winner === 0) {
    if (b.value > set.limit)
      return `You play for ${b.value}, and your game is worth ${set.limit}. *Überreizt*, overbid: 61 points no longer win it. Only a lucky jack in the skat or Schneider, 90 points, can save you now.`
    return `You play alone for ${b.value}. Your game is worth ${set.limit}, so the promise holds. ${set.lesson[chair]}`
  }
  const who = SEAT_NAME[b.winner]
  if (top > set.limit)
    return `${who} plays for ${b.value}. Lucky: you were already above your limit of ${set.limit}.`
  if (gaveUpEarly(b.history, set.limit))
    return `${who} plays for ${b.value}. You stopped although your limit was ${set.limit}. Go to your number, then stop.`
  return `${who} plays for ${b.value}. You went to your limit and stopped there, which is all you can do. ${set.lesson[chair]}`
}

const fresh = (s: AuctionSet, c: Chair): BidState => {
  const o = s.others[c]
  return advance(startBidding(DEALER[c]), [s.limit, o[0].limit, o[1].limit], DEALER[c])
}

export const AuctionTrainer = component(() => {
  const canSpeak = useSpeech()
  const set = shallowRef(AUCTIONS[0]!)
  const chair = shallowRef<Chair>('forehand')
  const b = shallowRef(fresh(set.value, chair.value))
  return () => {
    const [left, right] = set.value.others[chair.value]
    const dealer = DEALER[chair.value]
    const limits = [set.value.limit, left.limit, right.limit] as const
    const restart = (s: AuctionSet, c: Chair): void => {
      set.value = s
      chair.value = c
      b.value = fresh(s, c)
    }
    const say = (a: BidAction): void => {
      b.value = advance(applyBid(b.value, a, dealer), limits, dealer)
    }
    const done = b.value.stage === 'done'
    const speaking = b.value.stage === 'fore-alone' || b.value.turn === b.value.caller
    const next = minimumCall(b.value)
    const options = done ? [] : legalBidActions(b.value)
    const over =
      !done && (speaking ? (next ?? 0) > set.value.limit : b.value.value > set.value.limit)
    const script = b.value.history.map((e) => wordFor(e)[0]).join('. ')
    const rows = exchanges(b.value.history)
    // On a phone only the last three exchanges are shown while the talk goes on, so that the answers never move.
    const before = rows.slice(0, -SHOWN).map(([e]) => (e!.kind === 'bid' ? e!.value : 'weg'))

    return glossed(
      <div class={`table auction ${done ? 'over' : 'live'}`}>
        <div class="auction-you">
          <div class="auction-head">
            <fieldset class="seg" aria-label="Your chair">
              {CHAIRS.map(([id, label]) => (
                <button
                  type="button"
                  key={id}
                  aria-pressed={chair.value === id}
                  onClick={() => restart(set.value, id)}
                >
                  <Label en={label} />
                </button>
              ))}
            </fieldset>
            <fieldset class="seg" aria-label="Your cards">
              {AUCTIONS.map((s) => (
                <button
                  type="button"
                  key={s.id}
                  aria-pressed={set.value.id === s.id}
                  onClick={() => restart(s, chair.value)}
                >
                  <Both en={s.label} de={s.de} />
                </button>
              ))}
            </fieldset>
          </div>
          <Hand
            cards={sortHand(parseCards(set.value.hand), set.value.game)}
            size="clamp(54px, 16vw, 78px)"
            align="left"
          />
          <p>{rich(set.value.plan)}</p>
        </div>
        <div class="auction-script">
          <div class="lanes">
            {([1, 0, 2] as Seat[]).map((s) => {
              const p = positionOf(s, dealer)
              const active =
                !done &&
                b.value.stage !== 'fore-alone' &&
                (s === b.value.caller || s === b.value.listener)
              return (
                <p key={s} class={`lane-name${active ? ' active' : ''}`}>
                  <b>{SEAT_NAME[s]}</b>
                  <span>{p}</span>
                  <span lang="de">{CHAIR_DE[p]}</span>
                </p>
              )
            })}
          </div>
          {!done && (
            <p class="auction-before num">
              {before.length > 0 && `Before that: ${before.join(', ')}`}
            </p>
          )}
          <ol class="lanes script" aria-label="The auction so far" aria-live="polite">
            {rows.map((row, i) => (
              <li key={i}>
                {row.map((e) => {
                  const [de, en] = wordFor(e)
                  return (
                    <span key={e.kind} class={`word seat${e.seat} ${e.kind}`}>
                      <span class="vh">{SEAT_NAME[e.seat]}: </span>
                      <span lang="de">{de}</span>
                      <small class="num">{en}</small>
                    </span>
                  )
                })}
              </li>
            ))}
          </ol>
        </div>
        {!done ? (
          <div class="auction-turn">
            <p>
              {b.value.stage === 'fore-alone'
                ? 'Both others have passed without a number. You may still play for 18.'
                : speaking
                  ? `You speak to ${SEAT_NAME[b.value.listener]}. The next number is ${next}.`
                  : `${SEAT_NAME[b.value.caller]} asks: ${b.value.value}?`}
              {over && ` That is above your limit of ${set.value.limit}.`}
            </p>
            <div class="auction-say">
              {options.map((a) => {
                const [de, en] =
                  a.type === 'bid'
                    ? wordFor({ kind: 'bid', value: a.value })
                    : wordFor({ kind: a.type, value: b.value.value })
                return (
                  <button
                    type="button"
                    key={a.type}
                    class={`btn${a.type === 'pass' ? '' : ' primary'}`}
                    onClick={() => say(a)}
                  >
                    <span lang="de">{de}</span>
                    <small class="num">{en}</small>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div class="auction-turn">
            <p>{rich(verdict(b.value, set.value, chair.value))}</p>
            <p class="cap">
              Left had {left.plan}. Right had {right.plan}.
            </p>
            <div class="auction-say">
              <button
                type="button"
                class="btn primary"
                onClick={() => restart(set.value, chair.value)}
              >
                <Label en="Again" />
              </button>
              {canSpeak.value && (
                <span class="hear">
                  <SpeakButton text={script} label="Hear this auction in German" /> hear it
                </span>
              )}
            </div>
          </div>
        )}
      </div>,
    )
  }
})
