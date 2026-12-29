/** Level 3: is it a game, and what goes into the skat? */
import { computed, shallowRef } from 'vue'

import lab from '../../../../data/lab/handcount.json' with { type: 'json' }
import hands from '../../../../data/lab/hands.json' with { type: 'json' }
import { countSuitGame } from '../../../ai/handcount.ts'
import type { BidAdvice, DeclareAdvice } from '../../../ai/types.ts'
import {
  type Card,
  cardText,
  GRAND,
  isTrump,
  list,
  NULL,
  R10,
  RA,
  RK,
  RQ,
  rankOf,
  SUIT_NAME,
  type Suit,
  sortHand,
  suitOf,
  sumPoints,
} from '../../../engine/index.ts'
import { Both, Label } from '../../../ui/both.tsx'
import { component, whenDrawn } from '../../../ui/component.ts'
import { rich } from '../../../ui/rich.tsx'
import type { Outcome } from '../climb.ts'
import { Frame, Waiting } from '../frame.tsx'
import { gameWord, playedAs, plural } from '../gen/common.ts'
import { isWatertight, onAverage } from '../gen/grand.ts'
import {
  type DiscardQuestion,
  discardQuestion,
  type HandQuestion,
  handQuestion,
} from '../gen/pik.ts'
import { discardAdvice, opinionOnDiscard, type Pair } from '../judge.ts'
import { Bill, type CardMark, CardRows, GameChip } from '../parts.tsx'
import { type DrillProps, type Run, type Spec, useRun } from '../run.ts'

interface Props<Q, J> {
  run: Run<Q, J>
  q: Q
}

const half = (n: number): string => (Number.isInteger(n) ? String(n) : `${Math.floor(n) || ''}½`)
const pct = (x: number): string => `${Math.round(100 * x)}%`

// -------------------------------------------------------------------------------------------- is it a game

const HAND: Spec<HandQuestion, null> = {
  id: 'is-it-a-game',
  steps: ['clear cases', 'close to the mark', 'on the edge'],
  make: handQuestion,
}

export const IsItAGame = component(
  (p: DrillProps) => {
    const run = useRun(HAND, p)
    return () => <TenCards key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

/** Two wins out of three pay for the third game, which counts double. */
const BREAK_EVEN = 2 / 3
const ENOUGH = BREAK_EVEN - 0.01
/** From here on the club count says yes: suit games, and the rule of five. */
const MARK = 8.5
const FIVE = 5

type Outlook = BidAdvice['games'][number]

/** Other games that may turn out as good once the skat is known. */
const rivals = (a: BidAdvice, top: Outlook): Outlook[] =>
  a.games.filter((g) => g !== top && g.win > 0.45).slice(0, 2)

/**
 * What to make of it when the count says one thing and the computer another. The numbers are from the lab, which
 * has played hands by their count, and by trumps and aces.
 */
export function countNote(
  hand: readonly Card[],
  total: number,
  top: Outlook,
  a: BidAdvice,
): string {
  const bid = a.limit >= 18
  if (top.game === GRAND && total < FIVE)
    return 'The rule counts jacks, aces and the lead, nothing else. The cards behind your aces are extra.'
  if (bid && top.win < ENOUGH && rivals(a, top).length > 0)
    return 'The count looks at one suit at a time. It does not see that you may still choose.'
  const grand = top.game === GRAND
  const usual = (grand ? lab.grand : lab.suit).findLast((r) => r.count <= total)
  const of = (win: number): number => Math.round(100 * win)
  const more = `This one has ${bid ? 'more' : 'less'} in it than its number says.`
  if (!usual) return more
  const first = `${grand ? 'Grands' : 'Hands'} that count ${half(total)} won ${of(usual.win)} of 100 in our simulation`
  const trumps = hand.filter((c) => isTrump(c, top.game)).length
  const aces = hand.filter((c) => rankOf(c) === RA && !isTrump(c, top.game)).length
  const like = hands.suit.byTrumpsAndAces.find((r) => r.trumps === trumps && r.aces === aces)
  // Say it with trumps and aces if they explain the difference better than the count does.
  if (
    !grand &&
    like &&
    (bid ? like.win > usual.win + 0.05 && like.win > 0.64 : like.win < usual.win - 0.05)
  )
    return `${first}, but ${plural(trumps, 'trump')} with ${plural(aces, 'side ace')} ${bid ? '' : 'only '}${of(like.win)}.`
  if (!bid && usual.win < BREAK_EVEN && top.win > usual.win - 0.1)
    return `${first}. That is just under the line of two out of three, and so is this one.`
  return `${first}. ${more}`
}

/** The lines of the hand count with the cards they are about. */
export function countLabel(label: string, hand: readonly Card[], suit: number): string {
  const at = (s: number, ranks: readonly number[]): string =>
    ranks
      .map((r) => s * 8 + r)
      .filter((c) => hand.includes(c))
      .map((c) => cardText(c))
      .join(' ')
  if (label.startsWith('trump ace')) return `${at(suit, [RA])} counts double`
  if (label.startsWith('trump ten')) return `${at(suit, [R10])} counts double`
  const side = SUIT_NAME.findIndex((s) => label === `side strength in ${s}`)
  if (side >= 0) return `${SUIT_NAME[side]}: ${at(side, [RA, R10, RK, RQ])}`
  return label
}

/** For Null no count helps. What matters is whether they can force a trick on you, suit by suit. */
const nullRows = (hand: readonly Card[]) =>
  ([3, 2, 1, 0] as Suit[]).map((s) => {
    const cards = sortHand(
      hand.filter((c) => suitOf(c) === s),
      NULL,
    )
    return {
      key: String(s),
      text: cards.length > 0 ? rich(cards.map((c) => cardText(c)).join(' ')) : `no ${SUIT_NAME[s]}`,
      value: isWatertight(cards) ? 'no' : 'maybe',
    }
  })

/** Is it worth a bid, and how sure is that? */
export function bidOutcome(bid: boolean, a: BidAdvice): Outcome {
  const worth = a.limit >= 18
  if (bid === worth) return 'right'
  const best = Math.max(...a.games.map((g) => g.win))
  // A cautious pass on a thin game is a matter of taste, and so is a bid that just misses the mark.
  return (worth ? best < BREAK_EVEN + 0.06 : best > BREAK_EVEN - 0.07) ? 'close' : 'wrong'
}

/** The game to talk about: the one that brings most, or, if none pays, the one that wins most often. */
export function mainGame(a: BidAdvice): Outlook {
  const by = (f: (g: Outlook) => number): Outlook =>
    [...a.games].toSorted((x, y) => f(y) - f(x))[0]!
  const top = by((g) => onAverage(g.value, g.win))
  return a.limit >= 18 && onAverage(top.value, top.win) > 0 ? top : by((g) => g.win)
}

/** One or two sentences: which game, how often it wins, and what that means. */
export function whyBid(a: BidAdvice): string {
  const top = mainGame(a)
  const name = playedAs(top)
  if (a.limit < 18)
    return `Even as ${name}, the best it can be, it wins only ${pct(top.win)}. You need two out of three, because a lost game costs double.`
  if (top.win >= ENOUGH) {
    // Another game may allow a higher number: usually Grand.
    const high = a.games.find((g) => g !== top && g.limit === a.limit && g.limit > top.limit)
    const further = high
      ? ` As ${playedAs(high)} it still wins ${pct(high.win)}, so you may go up to ${a.limit}.`
      : ''
    return `Played as ${name} it wins ${pct(top.win)}. Two out of three are enough.${further}`
  }
  const others = rivals(a, top)
  return others.length > 0
    ? `As ${name} alone it would win only ${pct(top.win)}. But ${list(others.map((g) => gameWord(g.game)))} may do as well, and you choose after you have seen the skat.`
    : `As ${name} it wins ${pct(top.win)} before you know the skat. That alone is too little. But the two cards may turn another game into the better one, and you choose after you have seen them.`
}

function TenCards({ run, q }: Props<HandQuestion, null>) {
  const { advice: a } = q
  const say = (bids: boolean): void => run.answer(bidOutcome(bids, a))
  const done = run.outcome !== null
  const bid = a.limit >= 18
  const top = mainGame(a)
  // The count that fits the best game: rule of five for Grand, club count for suits.
  const byFive = top.game === GRAND
  const isNull = bid && top.game === NULL
  const suit = top.game < 4 ? top.game : q.suit
  const count = byFive ? q.grand : countSuitGame(q.hand, suit, q.seat === 'forehand')
  const mark = byFive ? FIVE : MARK
  return (
    <Frame
      run={run}
      task={
        <>
          Would you bid with this hand?
          <small>
            You sit in {q.seat}
            {q.seat === 'forehand' ? ' and would lead to the first trick' : ''}.
          </small>
        </>
      }
      panel={
        <div class="d-choices" style={{ '--cols': 2 }}>
          <button type="button" onClick={() => say(false)}>
            <Label en="Pass" />
          </button>
          <button type="button" onClick={() => say(true)}>
            <Both en="Bid" de="Achtzehn" />
          </button>
        </div>
      }
      feedback={
        done
          ? {
              ...(run.outcome === 'close'
                ? {
                    verdict: bid
                      ? `Arguable. The computer would bid, up to ${a.limit}.`
                      : 'Arguable. The computer would pass.',
                  }
                : { says: bid ? `you can bid, up to ${a.limit}` : 'you had better pass' }),
              why: whyBid(a),
              say: !bid && run.outcome === 'right' && q.count.total <= 6 ? 'fahrradklingel' : null,
            }
          : null
      }
    >
      <CardRows cards={q.hand} />
      {done && isNull && <Bill title="Null: can they catch you?" rows={nullRows(q.hand)} />}
      {done && !isNull && (
        <Bill
          title={byFive ? 'Rule of five for a Grand' : `Club count for ${gameWord(suit)}`}
          rows={count.lines.map((l) => ({
            text: rich(countLabel(l.label, q.hand, suit)),
            value: half(l.points),
            key: l.label,
          }))}
          total={{
            text: byFive ? 'Five is the least, six is a Grand' : 'The mark is 8½',
            value: half(count.total),
          }}
        />
      )}
      {done && !isNull && count.total >= mark !== bid && (
        <p class="d-note">{countNote(q.hand, count.total, top, a)}</p>
      )}
    </Frame>
  )
}

// ---------------------------------------------------------------------------------------- what to put away

const PUT: Spec<DiscardQuestion, DeclareAdvice> = {
  id: 'what-to-put-away',
  steps: ['suit games', 'closer calls', 'Grand and Null too'],
  make: discardQuestion,
  judge: (q) => discardAdvice(q.view, q.game),
}

export const WhatToPutAway = component(
  (p: DrillProps) => {
    const run = useRun(PUT, p)
    return () => <TwoOfTwelve key={run.n} run={run} q={run.q} />
  },
  ['seed', 'step'],
)

const TwoOfTwelve = component(
  (props: Props<DiscardQuestion, DeclareAdvice>) => {
    const picked = shallowRef<Card[]>([])
    const gone = shallowRef<Pair | null>(null)
    const opinionNow = computed(() =>
      gone.value && props.run.judged
        ? opinionOnDiscard(props.q.view, props.q.game, gone.value, props.run.judged)
        : null,
    )
    const outcome = (): Outcome | undefined => opinionNow.value?.outcome
    whenDrawn([outcome], () => {
      const now = outcome()
      if (now && !props.run.outcome) props.run.answer(now)
    })
    return () => {
      const { run, q } = props
      const advice = run.judged
      const opinion = opinionNow.value
      const done = run.outcome !== null && opinion !== null
      const tap = (c: Card): void => {
        picked.value = picked.value.includes(c)
          ? picked.value.filter((x) => x !== c)
          : [...picked.value, c].slice(-2)
      }
      const marks = new Map<Card, CardMark>()
      if (done) {
        for (const c of opinion.best) marks.set(c, gone.value!.includes(c) ? 'yes' : 'also')
        for (const c of gone.value!)
          if (!opinion.best.includes(c)) marks.set(c, run.outcome === 'wrong' ? 'no' : 'yes')
      }
      const best = advice?.options[0]
      const others = done
        ? advice!.options
            .slice(0, 3)
            .map((o) => `${o.discard!.map((c) => cardText(c)).join(' ')} ${pct(o.win)}`)
        : []
      return (
        <Frame
          run={run}
          task={<>You play {gameWord(q.game)}. Which two cards go into the skat?</>}
          panel={
            gone.value ? (
              <Waiting />
            ) : (
              <>
                <p class="d-hint">
                  {picked.value.length === 0
                    ? q.game === NULL
                      ? 'Get rid of what you cannot duck with. Keep the sevens.'
                      : 'Points that would be caught, or a short suit without the ace.'
                    : rich(
                        `${list(picked.value.map((c) => cardText(c)))}: ${sumPoints(picked.value) || 'no'} points for the skat.`,
                      )}
                </p>
                <button
                  type="button"
                  class="btn primary d-go"
                  disabled={picked.value.length !== 2}
                  onClick={() => {
                    gone.value = [picked.value[0]!, picked.value[1]!]
                  }}
                >
                  <Label en="Put them away" />
                </button>
              </>
            )
          }
          feedback={
            done
              ? {
                  ...(run.outcome === 'right'
                    ? {}
                    : { answer: list(opinion.best.map((c) => cardText(c))) }),
                  why: (
                    <>
                      <p>{rich(opinion.text)}</p>
                      {best && others.length > 1 && (
                        <p class="cap num">{rich(`Wins with ${others.join(', ')}.`)}</p>
                      )}
                    </>
                  ),
                }
              : null
          }
        >
          <p class="d-info">
            <GameChip game={q.game} />
            <span class="num">
              worth <b>{q.value}</b>
            </span>
          </p>
          <CardRows
            cards={q.hand}
            onTap={tap}
            disabled={gone.value !== null}
            picked={done ? [] : (gone.value ?? picked.value)}
            marks={marks}
            dim={(c) => done && !marks.has(c)}
            label="your twelve cards"
          />
        </Frame>
      )
    }
  },
  ['run', 'q'],
)
