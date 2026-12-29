/**
 * Before a Schieberamsch: look at the skat or hand it on unseen, and which two cards to hand on.
 *
 * Two things in a hand take tricks nobody wants: a jack, and an ace or a ten without a small card of its suit. Counting them
 * says whether to look. With none or one the simulation mostly hands the skat on unseen, with two it mostly looks, with three
 * it nearly always does (docs/coach.md).
 */
import type { PushAdvice } from '../ai/types.ts'
import {
  type Action,
  type Card,
  cap,
  forehand,
  isDud,
  isFull,
  isJack,
  list,
  nextSeat,
  type Pair,
  pointsOf,
  RAMSCH,
  type Suit,
  sortHand,
  suitOf,
  sumPoints,
  type View,
} from '../engine/index.ts'
import type { CoachNote, MoveReview, Names, Reason, Verdict } from './types.ts'
import { cards, count, num, seated, suitName, suitOne, t } from './words.ts'

const SUITS: readonly Suit[] = [3, 2, 1, 0]
const isLast = (v: View): boolean => v.seat === v.dealer
const looked = (v: View): boolean => v.hand.length > 10
const samePair = (a: Pair, b: Pair): boolean => a.every((c) => b.includes(c))
const ordered = (cs: readonly Card[]): Card[] => sortHand(cs, RAMSCH)
/** The cards of a suit without its jack, highest first. */
const plain = (cs: readonly Card[], s: Suit): Card[] =>
  ordered(cs.filter((c) => suitOf(c) === s && !isJack(c)))
const isPicture = (c: Card): boolean => !isJack(c) && !isFull(c) && !isDud(c)

/** Aces and tens that no small card of their suit can hide. */
const exposed = (hand: readonly Card[]): Card[] =>
  SUITS.flatMap((s) => {
    const suit = plain(hand, s)
    return suit.some(isDud) ? [] : suit.filter(isFull).slice(0, 1)
  })

interface Danger {
  jacks: Card[]
  exposed: Card[]
  /** How many things in this hand take tricks. */
  count: number
}
export function dangerOf(hand: readonly Card[]): Danger {
  const jacks = ordered(hand.filter(isJack))
  const open = exposed(hand)
  return { jacks, exposed: open, count: jacks.length + open.length }
}

/** "♠J, and ♥A without a small heart" */
function named(d: Danger): string {
  const [one] = d.exposed
  const jacks = d.jacks.length > 0 ? cards(d.jacks) : ''
  const open =
    one === undefined
      ? ''
      : d.exposed.length === 1
        ? `${t(one)} without a small ${suitOne(suitOf(one))}`
        : `${cards(d.exposed)} without a small card beside them`
  return jacks && open ? `${jacks}, and ${open}` : jacks || open
}

// ---------------------------------------------------------------------------------------------------------
// Facts

export function pushFacts(v: View, names?: Names): string[] {
  const out = [
    '*Schieberamsch*: each of you in turn looks at the skat and hands on two cards, or hands it on unseen. Jacks stay in the hand.',
  ]
  if (v.shoved.length > 0)
    out.push(
      `${cap(list(v.shoved.map((s) => seated(names, v.seat, s))))} handed the skat on unseen: the deal counts ${v.shoved.length === 1 ? 'double' : 'four times'}.`,
    )
  out.push(
    isLast(v)
      ? 'You are the last. What you hand on becomes the skat, and it goes to whoever takes the last trick.'
      : `${cap(seated(names, v.seat, nextSeat(v.seat)))} gets what you hand on${v.seat === forehand(v.dealer) ? ', and then the dealer has a turn as well' : ' and has the last turn'}.`,
  )
  const d = dangerOf(v.hand)
  out.push(
    d.count
      ? `What takes tricks in your hand: ${named(d)}.`
      : 'Nothing in your hand has to take a trick: no jack, and a small card beside every ace and ten.',
  )
  const small = v.hand.filter(isDud).length
  out.push(
    small
      ? `Small cards from seven to nine: ${num(small)}. They get you under the tricks of the others.`
      : 'You hold no small card at all, nothing below a queen.',
  )
  return out
}

// ---------------------------------------------------------------------------------------------------------
// Look, or hand it on unseen

function lookReason(v: View, look: boolean): Reason {
  const d = dangerOf(v.hand)
  const small = v.hand.filter(isDud).length
  const id = look ? 'push-look' : 'push-unseen'
  const say = (text: string, weight: number): Reason => ({ id, text, weight })
  if (look) {
    if (d.count >= 2)
      return say(
        `${cap(named(d))}: ${num(d.count)} things that take tricks. That is no hand for a deal that counts double. Look, and hand on the two cards that hurt most.`,
        0.8,
      )
    if (small <= 3)
      return say(
        `${small ? `Only ${count(small, 'small card')}` : 'No small card'}, so there will be tricks you cannot get under. Look, and hand on two of the high ones.`,
        0.6,
      )
    return say(
      'It is close. By looking you get rid of two cards, and the deal does not count double.',
      0.4,
    )
  }
  if (d.count <= 1)
    return say(
      `${d.count ? `Only ${named(d)} has to take a trick` : 'No jack, and a small card beside every ace and ten'}. Your hand gets under most tricks as it is. Handing the skat on unseen, *schieben*, doubles the deal, and it is more likely that somebody else pays.`,
      0.8,
    )
  if (small >= 5)
    return say(
      `${cap(num(small))} small cards make up for ${named(d)}. You get under most tricks, so let the deal count twice as much.`,
      0.6,
    )
  return say(
    'It is close. If you hand the skat on unseen, somebody else has to live with those two cards, and the deal counts twice as much.',
    0.4,
  )
}

function lookThoughts(v: View, look: boolean): string[] {
  const d = dangerOf(v.hand)
  return [
    `What in my hand takes tricks? ${d.count ? `${cap(named(d))}.` : 'Nothing. No jack, no ace or ten without a small card.'}`,
    look === d.count >= 2
      ? look
        ? 'With two or more of those I look, and my two worst cards go on.'
        : 'With none or one of those I hand the skat on unseen, and the deal may count twice as much.'
      : look
        ? 'That sounds harmless, but not harmless enough for a doubled deal. I look.'
        : 'With two of those I usually look. But the rest of the hand is low enough, so the deal may count twice as much.',
  ]
}

// ---------------------------------------------------------------------------------------------------------
// Which two

/** What speaks for handing on these two cards, strongest first. */
function pairReasons(v: View, pair: Pair): Reason[] {
  const out: Reason[] = []
  const away = ordered(pair)
  const open = away.filter((c) => exposed(v.hand).includes(c))
  const fulls = away.filter(isFull)
  const pictures = away.filter(isPicture)
  const emptied = SUITS.filter(
    (s) => plain(pair, s).length > 0 && plain(v.hand, s).length === plain(pair, s).length,
  )
  if (emptied.length > 0 && !pair.every(isDud))
    out.push({
      id: 'push-empty-a-suit',
      text: `Without ${cards(away.filter((c) => emptied.includes(suitOf(c))))} you have no ${list(emptied.map(suitName), 'and no')} left. Whenever somebody leads ${emptied.length === 1 ? 'one' : 'those'}, you can throw a dangerous card away.`,
      weight: 0.85,
    })
  if (open.length > 0)
    out.push({
      id: 'push-exposed',
      text:
        open.length === 1
          ? `${t(open[0]!)} has no small ${suitOne(suitOf(open[0]!))} beside it. When ${suitName(suitOf(open[0]!))} are led, you cannot get under with it.`
          : `${cards(open)} have no small card beside them. When their suits are led, you cannot get under.`,
      weight: 0.8,
    })
  if (fulls.length > 0)
    out.push({
      id: 'push-fulls',
      text: `${cards(fulls)} ${fulls.length === 1 ? 'is' : 'are'} ${sumPoints(fulls)} points that you do not want in your own tricks.`,
      weight: 0.7,
    })
  if (pictures.length > 0)
    out.push({
      id: 'push-pictures',
      text: `${cards(pictures)} ${pictures.length === 1 ? 'is' : 'are'} too high to get under much, and you will not miss ${pictures.length === 1 ? 'it' : 'them'}.`,
      weight: 0.5,
    })
  if (fulls.length === 0 && pictures.length === 0)
    out.push({
      id: 'push-small',
      text: `You have small cards enough. ${cap(cards(away))} can go, and the suit gets shorter.`,
      weight: 0.4,
    })
  if (isLast(v))
    out.push({
      id: 'push-to-the-skat',
      text: `They become the skat, with ${sumPoints(pair) || 'no'} points in it for whoever takes the last trick. Do not let that be you.`,
      weight: 0.3,
    })
  return out.toSorted((a, b) => b.weight - a.weight).slice(0, 3)
}

/** One card handed on instead of another. The order is that of how often the first one was the better choice. */
const SWAPS: readonly ((hand: readonly Card[], better: Card, other: Card) => string | null)[] = [
  (_, b, x) =>
    isFull(b) && isDud(x)
      ? `${t(x)} is a small card and gets you under tricks. ${t(b)} takes them.`
      : null,
  (hand, b, x) => {
    const [mine, theirs] = [plain(hand, suitOf(b)), plain(hand, suitOf(x))]
    if (!isFull(b) || !isFull(x) || mine.length >= theirs.length) return null
    const [less, more] = [mine.filter((c) => c < b), theirs.filter((c) => c < x)]
    return more.length > less.length
      ? `${t(x)} has ${cards(more)} below it, so you can duck a while. ${t(b)} has ${less.length > 0 ? `only ${cards(less)}` : 'nothing'}.`
      : `${t(b)} comes from the shorter suit, which is gone sooner.`
  },
  (hand, b, x) =>
    !isDud(b) && plain(hand, suitOf(b)).length === 1 && plain(hand, suitOf(x)).length > 1
      ? `${t(b)} is your only ${suitOne(suitOf(b))}. Without it you can throw a dangerous card away whenever that suit is led.`
      : null,
  (hand, b, x) =>
    isFull(b) && isPicture(x) && plain(hand, suitOf(x)).length > 1
      ? `${t(b)} costs you ${pointsOf(b)} points when it takes a trick, ${t(x)} only ${pointsOf(x)}.`
      : null,
  (_, b, x) =>
    isPicture(b) && isDud(x)
      ? `${t(x)} is a small card you will need. ${t(b)} mostly gets in the way.`
      : null,
  (hand, b, x) =>
    plain(hand, suitOf(b)).length < plain(hand, suitOf(x)).length
      ? `${t(b)} comes from the shorter suit. The sooner it is gone, the sooner you can throw something away.`
      : null,
  (_, b, x) =>
    suitOf(b) === suitOf(x) && isFull(b) && isFull(x) && b > x
      ? `Of the two ${t(b)} is the bigger burden: ${pointsOf(b)} points, and nothing beats it.`
      : null,
  (_, b, x) =>
    pointsOf(b) > pointsOf(x)
      ? `${t(b)} carries ${pointsOf(b)} points, ${t(x)} ${pointsOf(x) || 'none'}.`
      : null,
  (_, b, x) =>
    isDud(b) && isDud(x) && b % 8 > x % 8
      ? `${t(x)} is the smaller card, and small cards you keep.`
      : null,
]

/** Why one pair is better than another: the best argument for one of its cards against one of the others. */
function swapReason(hand: readonly Card[], better: Pair, other: Pair): string | null {
  const [mine, theirs] = [
    better.filter((c) => !other.includes(c)),
    other.filter((c) => !better.includes(c)),
  ]
  for (const swap of SWAPS)
    for (const b of mine)
      for (const x of theirs) {
        const text = swap(hand, b, x)
        if (text) return text
      }
  return null
}

export function explainPush(v: View, advice: PushAdvice, _names?: Names): CoachNote {
  const best = advice.options[0]
  if (looked(v) && best) {
    const away = ordered(best.cards)
    const d = dangerOf(v.hand)
    return {
      headline: `Hand on ${cards(away)}`,
      reasons: pairReasons(v, best.cards),
      thinking: [
        `What in my hand takes tricks? ${d.count ? `${cap(named(d))}.` : 'Nothing has to.'}${d.jacks.length > 0 ? ' The jacks have to stay.' : ''}`,
        'Of the rest: which cards hurt most when they take one, and which suit can I be rid of altogether?',
        `${cards(away)}, then.`,
      ],
    }
  }
  return {
    headline: advice.look ? 'Pick up the skat and hand on two cards' : 'Hand the skat on unseen',
    reasons: [lookReason(v, advice.look)],
    thinking: lookThoughts(v, advice.look),
  }
}

// ---------------------------------------------------------------------------------------------------------
// What was done

/** Points on the own sheet. Two runs of the simulation differ by about four, so nothing below five is held against anybody. */
const STEPS: readonly (readonly [gap: number, verdict: Verdict])[] = [
  [5, 'good'],
  [12, 'slip'],
  [30, 'mistake'],
]

function reviewPair(v: View, pair: Pair, advice: PushAdvice): MoveReview {
  const best = advice.options[0]
  const mine = advice.options.find((o) => samePair(o.cards, pair))
  if (!best || !mine)
    return {
      lost: 0,
      lostPoints: 0,
      verdict: 'good',
      text: `${cards(ordered(pair))} may go.`,
      reasons: [],
    }
  const gap = Math.max(0, best.expected - mine.expected)
  const same = samePair(best.cards, mine.cards)
  const verdict = same ? 'best' : (STEPS.find(([most]) => gap <= most)?.[1] ?? 'blunder')
  const base = { lost: Math.max(0, best.win - mine.win), lostPoints: 0, verdict }
  if (verdict === 'best' || verdict === 'good') {
    const reasons = pairReasons(v, mine.cards)
    return { ...base, text: `${same ? 'Right.' : 'Good enough.'} ${reasons[0]!.text}`, reasons }
  }
  const reasons = pairReasons(v, best.cards)
  const why = swapReason(v.hand, best.cards, mine.cards) ?? reasons[0]!.text
  return {
    ...base,
    text: `Better: hand on ${cards(ordered(best.cards))}. ${why} On average that costs you about ${Math.round(gap)} points on the sheet.`,
    reasons,
    broke: ['ramsch-push'],
  }
}

export function reviewPush(v: View, action: Action, advice: PushAdvice, names?: Names): MoveReview {
  if (action.type === 'push') return reviewPair(v, action.cards, advice)
  const did = action.type === 'pickup'
  const right = did === advice.look
  const { reasons } = explainPush(v, advice, names)
  const why = reasons[0]?.text ?? ''
  // Looking only gives up the chance of a doubled deal. Not looking can cost twice, the more so the more tricks the hand takes.
  const danger = dangerOf(v.hand).count
  const verdict: Verdict = did || danger <= 1 ? 'good' : danger === 2 ? 'slip' : 'mistake'
  return {
    lost: 0,
    lostPoints: 0,
    verdict: right ? 'best' : verdict,
    text: right
      ? `Right. ${why}`
      : did
        ? danger <= 1
          ? `Fine, looking is the careful way. But this hand was good enough to hand the skat on unseen. ${why}`
          : 'Fine, and it is close. The simulation would have handed the skat on unseen.'
        : verdict === 'good'
          ? 'Bold, but not wrong. The simulation would have looked.'
          : `Better was to look. ${why}`,
    reasons,
    ...(right || verdict === 'good' ? {} : { broke: ['ramsch-push'] }),
  }
}
