/**
 * The coach in a Ramsch: what to have in mind, why this card, and what was wrong with that one. The numbers come from a
 * simulation that plays the deal to its end many times; they are good for comparing cards and no promise.
 */
import type { PlayAdvice, PlayOption } from '../ai/types.ts'
import { type Card, cap, isVoid, list, type Seat, sumPoints, type View } from '../engine/index.ts'
import { optionOf } from './numbers.ts'
import { contrasts } from './ramschContrast.ts'
import { type RamschPos, readRamsch, sameCard } from './ramschRead.ts'
import { RAMSCH_MAXIMS } from './ramschRules.ts'
import { compose, type Found, firstSaying, gather, sayingOf, toReason } from './reasons.ts'
import type { CoachNote, MoveReview, Names, Reason, Verdict } from './types.ts'
import { cards, count, lower, pts, seated, suitName, t, vary } from './words.ts'

const bold = (x: string | number): string => `**${x}**`
const name = (p: RamschPos, s: Seat): string => (s === p.me ? 'you' : seated(p.names, p.me, s))

export const consultRamsch = (p: RamschPos): Found<RamschPos>[] =>
  gather(p, RAMSCH_MAXIMS, p.legal, (a, b) => sameCard(p, a, b))

// ---------------------------------------------------------------------------------------------------------
// Facts

export function ramschFacts(v: View, names?: Names): string[] {
  const p = readRamsch(v, names)
  const out: string[] = []
  if (v.tricks.length === 0)
    out.push(
      '*Ramsch*: everybody plays alone, only the jacks are trumps, and whoever has the most points pays.',
    )
  else out.push(standing(p))
  out.push(trickFact(p))
  out.push(
    p.jacksOut.length > 0 ? `Jacks still out: ${cards(p.jacksOut)}.` : 'No jack is out any more.',
  )
  const low = p.suits.filter(
    (s) => s.mine.length > 0 && s.out.length > 0 && s.out.at(-1)! > s.mine.at(-1)!,
  )
  if (low.length > 0)
    out.push(
      `You can always get under in ${list(low.map((s) => suitName(s.suit)))}: ${cards(low.map((s) => s.mine.at(-1)!))} ${low.length === 1 ? 'is' : 'are'} lower than everything that is out.`,
    )
  else if (p.left > 1)
    out.push('No card of yours is sure to go under. Once you are on lead, you may well stay there.')
  const threat = threatFact(p)
  if (threat) out.push(threat)
  for (const s of p.others) {
    const suits = p.suits
      .filter((x) => x.out.length > 0 && isVoid(p.k, s, x.suit))
      .map((x) => suitName(x.suit))
    if (suits.length > 0) out.push(`${cap(name(p, s))} has no ${list(suits, 'and no')}.`)
  }
  if (out.length < 6) out.push(skatFact(p))
  return out.slice(0, 6)
}

function standing(p: RamschPos): string {
  if (p.ahead.length === 0) return 'Nobody has any points yet.'
  const mine = `You have ${bold(p.points[p.me])}`
  const rest = p.others.map((s) => `${name(p, s)} ${p.points[s]}`).join(', ')
  const pays =
    p.ahead.length === 3
      ? 'All three are level, and then nobody pays.'
      : p.ahead.length > 1
        ? 'The top is shared for now, and then both pay.'
        : p.ahead[0] === p.me
          ? 'You have the most, so for now you would pay.'
          : `For now ${name(p, p.ahead[0]!)} would pay.`
  return `${mine}, ${rest}. ${pays}`
}

function trickFact(p: RamschPos): string {
  if (p.turn === 0)
    return `You lead. ${cap(name(p, p.others[0]))} plays next, ${name(p, p.others[1])} last.`
  const rest =
    p.after.length > 0 ? `${cap(name(p, p.after[0]!))} still plays after you.` : 'You play last.'
  return `${cap(name(p, p.topSeat!))} is on top with ${t(p.top!)}, ${pts(p.pot)} on the table. ${rest}`
}

/** One player with every trick, or one without any: both change what the others should do. */
function threatFact(p: RamschPos): string | null {
  const played = p.v.tricks.length
  if (p.sweeper !== null && played >= 4)
    return p.sweeper === p.me
      ? 'You have every trick so far. All ten would be a *Durchmarsch* and bring you 120.'
      : `${cap(name(p, p.sweeper))} has every trick so far. All ten would be a *Durchmarsch*: 120 for them.`
  const without = ([0, 1, 2] as Seat[]).filter((s) => p.tricks[s] === 0)
  if (played >= 5 && without.length === 1)
    return without[0] === p.me
      ? 'You have no trick yet. If it stays that way, you are the *Jungfrau* and the loser pays double.'
      : `${cap(name(p, without[0]!))} has no trick yet. A *Jungfrau* doubles what the loser pays.`
  return null
}

function skatFact(p: RamschPos): string {
  if (p.v.skat)
    return `The last trick brings the skat, and you know it: ${cards(p.v.skat)}, ${pts(sumPoints(p.v.skat))}.`
  return 'The skat goes to whoever takes the last trick. Nobody knows what is in it.'
}

// ---------------------------------------------------------------------------------------------------------
// The card to play

/** Differences on the sheet below this many points are nothing to talk about. */
const LEVEL = 1.5

/** What the simulation says about two cards, in points that this player takes home. */
function numbers(a: PlayAdvice, best: Card, other: Card): string | null {
  const [x, y] = [optionOf(a, best), optionOf(a, other)]
  if (!a.samples || !x || !y || y.points - x.points < 2) return null
  return `In the simulation you end up with ${pts(Math.round(x.points))} on average after ${t(best)}, and with ${Math.round(y.points)} after ${t(other)}.`
}

interface Plain extends Reason {
  think: string
}

/** The first difference that speaks for a card, against the others in the order given. */
function difference(p: RamschPos, best: Card, others: readonly Card[]): Plain | null {
  for (const other of others) {
    if (sameCard(p, best, other)) continue
    const [first] = contrasts(p, best, other)
    if (first) return { id: first.id, text: first.text, think: first.think, weight: 0.3 }
  }
  return null
}

/** Rules below this weight are a hint and not what a player would call the usual card. */
const USUAL = 0.4

/**
 * Puts the card to recommend first: the best one in the simulation, or one that a rule speaks for if the simulation cannot
 * tell the two apart. A learner can use the rule again tomorrow.
 */
function settled(a: PlayAdvice, found: readonly Found<RamschPos>[]): PlayAdvice {
  const [top] = a.options
  if (!top || found.some((f) => f.hit.pro.includes(top.card))) return a
  for (const f of found) {
    if (f.weight < USUAL) continue
    const ruled = a.options.find((o) => f.hit.pro.includes(o.card))
    if (ruled && top.score - ruled.score < LEVEL)
      return { ...a, options: [ruled, ...a.options.filter((o) => o !== ruled)] }
  }
  return a
}
export function settleRamsch(v: View, advice: PlayAdvice): PlayAdvice {
  const p = readRamsch(v)
  return p.legal.length > 1 ? settled(advice, consultRamsch(p)) : advice
}

/** For cards no rule speaks for: the usual card if there is one, and what makes this one better. */
function plainReasons(
  p: RamschPos,
  a: PlayAdvice,
  best: Card,
  found: readonly Found<RamschPos>[],
): Plain[] {
  const top = Math.max(...a.options.map((o) => o.score))
  if (a.options.every((o) => top - o.score < LEVEL))
    return [
      {
        id: 'no-difference',
        text: 'It makes no difference here. Every card comes out about the same.',
        weight: 0.2,
        think: 'Does it matter which card I play? Not this time.',
      },
    ]
  const others = a.options.map((o) => o.card).filter((c) => c !== best)
  const usual = found.find(
    (f) => f.weight >= USUAL && f.hit.pro.length > 0 && !f.hit.pro.includes(best),
  )
  // Of the cards a rule asks for, the one that does best is the fair comparison.
  const rival = usual && a.options.find((o) => usual.hit.pro.includes(o.card))?.card
  if (usual && rival !== undefined) {
    const rule = lower(usual.maxim.rule)
    const direct = difference(p, best, [rival])
    const reason = direct ?? difference(p, best, others)
    const nums = direct
      ? null
      : (numbers(a, best, rival) ?? `Here ${t(best)} comes out a little better.`)
    return [
      ...(reason ? [reason] : []),
      {
        id: 'exception',
        text: `Usually ${t(rival)} would be the card: ${rule}${nums ? ` ${nums}` : ''}`,
        weight: 0.2,
        think: `My first idea is ${t(rival)}: ${rule} But this time ${t(best)} is better.`,
      },
    ]
  }
  const against = found.find((f) => f.hit.con.includes(best) && f.hit.but?.(best))
  const reason = difference(p, best, others)
  const nums = reason || others[0] === undefined ? null : numbers(a, best, others[0])
  return [
    ...(reason ? [reason] : []),
    ...(against
      ? [
          {
            id: 'exception',
            text: `Usually you would keep ${t(best)}: ${lower(against.maxim.rule)}${nums ? ` ${nums}` : ''}`,
            weight: 0.2,
            think: `I do not like to part with ${t(best)}. But the other cards are worse here.`,
          },
        ]
      : reason
        ? []
        : [
            {
              id: 'numbers',
              text: `No rule of thumb covers this. ${nums ?? `${t(best)} is a good guess.`}`,
              weight: 0.2,
              think:
                'No rule I know fits here, so I ask of every card: who takes this trick, and what do I keep?',
            },
          ]),
  ]
}

function stand(p: RamschPos): string {
  if (p.v.tricks.length === 0) return 'A Ramsch. I want few points, and best of all no trick.'
  const mine = p.points[p.me]
  const left = `${cap(count(p.left, 'trick is', 'tricks are'))} left.`
  if (p.ahead.length === 0) return `Nobody has any points yet. ${left}`
  if (p.ahead.includes(p.me))
    return `I have ${mine} points, ${p.ahead.length > 1 ? 'and nobody has more' : 'more than the others'}. Every further one hurts. ${left}`
  const most = p.points[p.ahead[0]!]
  const them =
    p.ahead.length > 1 ? 'the others have' : `${seated(p.names, p.me, p.ahead[0]!, 'my')} has`
  return `I have ${mine ? pts(mine) : 'nothing'}, ${them} ${most}${p.ahead.length > 1 ? ' each' : ''}. ${left}`
}

export function explainRamsch(v: View, given: PlayAdvice, names?: Names): CoachNote {
  const p = readRamsch(v, names)
  const top = given.options[0]?.card
  if (top === undefined) return { headline: 'Nothing to decide', reasons: [], thinking: [] }
  if (p.legal.length === 1)
    return { headline: `${t(top)}, your only legal card`, reasons: [], thinking: [] }
  if (p.legal.every((c) => sameCard(p, c, top)))
    return {
      headline: `${cards(p.legal, 'or')}, it is the same card here`,
      reasons: [],
      thinking: [],
    }
  const found = consultRamsch(p)
  const advice = settled(given, found)
  const best = advice.options[0]!.card
  const support = found.filter((f) => f.hit.pro.includes(best) && f.hit.why(best))
  const main = support[0]
  const plain = main ? [] : plainReasons(p, advice, best, found)
  const reasons: Reason[] = main
    ? support.slice(0, 3).map((f) => toReason(f, f.hit.why(best)))
    : plain.map(({ id, text, weight }) => ({ id, text, weight }))
  const steps = main ? (main.hit.think?.(best) ?? []) : plain.map((x) => x.think).toReversed()
  const twins = p.legal.filter((c) => c !== best && sameCard(p, c, best))
  return {
    headline: `${cards(
      [best, ...twins].toSorted((a, b) => a - b),
      'or',
    )}${main?.hit.head ? `, ${main.hit.head(best)}` : ''}`,
    reasons,
    thinking: [
      stand(p),
      ...steps,
      vary(p, 'so', [`So: ${t(best)}.`, `${t(best)}, then.`, `So ${t(best)} it is.`]),
    ].slice(0, 5),
    ...firstSaying(reasons),
  }
}

// ---------------------------------------------------------------------------------------------------------
// The card that was played

/**
 * What having to pay costs on the sheet against somebody else having to pay, counted like the simulation counts: the own
 * score minus the average of the others. Losers had 73 points on average, doubled in one deal out of four.
 */
const PAYING = 138

function verdictOf(a: PlayAdvice, best: PlayOption, mine: PlayOption): Verdict {
  const noise = a.samples ? Math.min(0.06, 0.3 / Math.sqrt(a.samples)) : 0.03
  const x = (best.score - mine.score) / PAYING - noise
  if (!a.samples) return x <= 0.05 ? 'good' : x <= 0.2 ? 'slip' : 'mistake'
  return x <= 0.015 ? 'good' : x <= 0.07 ? 'slip' : x <= 0.2 ? 'mistake' : 'blunder'
}

/**
 * What the card cost: points of one's own, or, if those are not what makes it bad, that one has to pay more often. No number
 * for the chance, because it would sound like a promise.
 */
function price(a: PlayAdvice, best: PlayOption, mine: PlayOption): string {
  if (!a.samples) return ''
  const points = mine.points - best.points
  const often = best.win - mine.win >= 0.05
  // The sentence before this one talks about the better card, so the card that costs has to be named.
  if (points >= 2 && !(often && best.score - mine.score > 5 * points))
    return `Your ${t(mine.card)} costs you about ${Math.round(points)} points on average.`
  return often ? `With ${t(mine.card)} you are more likely to be the one who pays.` : ''
}

/** Everything a review looks at. */
interface Case {
  p: RamschPos
  chosen: Card
  mine: PlayOption
  best: PlayOption
  advice: PlayAdvice
  found: readonly Found<RamschPos>[]
}
const speaksFor = (found: readonly Found<RamschPos>[], c: Card): Found<RamschPos>[] =>
  found.filter((f) => f.hit.pro.includes(c) && f.hit.why(c))
const plain = (all: readonly Plain[]): Reason[] =>
  all.map(({ id, text, weight }) => ({ id, text, weight }))

type Verdictless = Omit<MoveReview, 'verdict' | 'lost' | 'lostPoints'>

function praise({ p, chosen, best, advice, found }: Case, verdict: 'best' | 'good'): Verdictless {
  const rules = speaksFor(found, chosen)
    .slice(0, 2)
    .map((f) => toReason(f, f.hit.why(chosen)))
  const others = verdict === 'best' ? plainReasons(p, advice, chosen, found) : []
  const reasons = rules.length > 0 ? rules : plain(others.filter(({ id }) => id !== 'exception'))
  const word =
    verdict === 'best'
      ? vary(p, 'yes', ['That is the card.', 'Right.', 'Yes.', 'Exactly.'])
      : vary(p, 'fine', ['Good enough.', 'Fine.', 'Nothing wrong with that.'])
  return {
    ...compose(word, reasons[0]?.text ?? `${t(best.card)} is worth about the same.`),
    ...(verdict === 'good' ? { better: best.card } : {}),
    reasons,
    ...firstSaying(reasons),
  }
}

interface Fault {
  /** What was wrong with the card, or what the better one has over it. Nothing if only the numbers say so. */
  why: string | undefined
  /** The rule that was broken, if it was one. */
  lesson: Found<RamschPos> | undefined
  /** The card follows a rule itself: it is the one that players would call the usual card. */
  usual: boolean
}

function faultOf({ p, chosen, best, found }: Case): Fault {
  const warned = found.find(
    (f) => f.hit.con.includes(chosen) && f.hit.but?.(chosen) && !f.hit.con.includes(best.card),
  )
  // What was wrong with this card says more than what is right about the other one.
  if (warned) return { why: warned.hit.but?.(chosen, best.card), lesson: warned, usual: false }
  const missed = speaksFor(found, best.card).find(
    (f) => !f.hit.pro.includes(chosen) && !f.hit.also?.(chosen),
  )
  const [contrast] = contrasts(p, best.card, chosen)
  const usual = found.some(
    (f) =>
      f.weight >= USUAL && f.hit.pro.includes(chosen) && (!missed || f.weight >= missed.weight),
  )
  return { why: contrast?.text ?? missed?.hit.why(best.card), lesson: missed, usual }
}

function criticize(
  { p, chosen, mine, best, advice, found }: Case,
  { why, lesson, usual }: Fault,
): Verdictless {
  const forBest = speaksFor(found, best.card)
  // Two cards that look alike: then the numbers are all there is to say.
  const alike = why ? null : numbers(advice, best.card, chosen)
  const saying = !usual && lesson && sayingOf(lesson)
  return {
    ...compose(
      usual
        ? `The usual card. This time ${t(best.card)} is better.`
        : `Better was ${t(best.card)}.`,
      why ?? (alike ? `There is no rule behind it. ${alike}` : ''),
      alike ? '' : price(advice, best, mine),
    ),
    better: best.card,
    reasons:
      forBest.length > 0
        ? forBest.slice(0, 3).map((f) => toReason(f, f.hit.why(best.card)))
        : plain(plainReasons(p, advice, best.card, found)),
    // One mistake, one lesson. Whoever followed a rule has no lesson to repeat.
    broke: lesson && !usual ? [lesson.maxim.id] : [],
    ...(saying ? { saying } : {}),
  }
}

/** For somebody who played the card that a rule asks for: never more than a slip, and no reproach without a reason in words. */
function judgeUsual(x: Case, fault: Fault): Verdictless & { verdict: Verdict } {
  if (fault.why) return { verdict: 'slip', ...criticize(x, fault) }
  const { better, reasons } = criticize(x, fault)
  const text = `This time ${t(x.best.card)} comes out better, but there is no rule behind it.`
  return {
    verdict: 'good',
    ...compose('The usual card.', text),
    ...(better === undefined ? {} : { better }),
    reasons,
  }
}

export function reviewRamsch(v: View, chosen: Card, given: PlayAdvice, names?: Names): MoveReview {
  const p = readRamsch(v, names)
  const nothing = { verdict: 'best', lost: 0, lostPoints: 0 } as const
  if (p.legal.length === 1)
    return { ...nothing, reasons: [], ...compose('', `${t(chosen)} was your only legal card.`) }
  if (p.legal.every((c) => sameCard(p, c, chosen)))
    return { ...nothing, reasons: [], ...compose('', `${cards(p.legal)} are the same card here.`) }
  const found = consultRamsch(p)
  const advice = settled(given, found)
  const best = advice.options[0]!
  // Whoever plays the card with the best number is right as well, even if the coach would rather talk about another one.
  const top = advice.options.reduce((most, o) => (o.score > most.score ? o : most), best)
  const mine = optionOf(advice, chosen) ?? top
  const x: Case = { p, chosen, mine, best, advice, found }
  if ([best, top].some((o) => sameCard(p, chosen, o.card)))
    return { ...nothing, ...praise(x, 'best') }
  const verdict = verdictOf(advice, top, mine)
  const lost = {
    lost: Math.max(0, top.win - mine.win),
    lostPoints: Math.max(0, mine.points - top.points),
  }
  if (verdict === 'best' || verdict === 'good') return { verdict, ...lost, ...praise(x, verdict) }
  const fault = faultOf(x)
  return { verdict, ...lost, ...(fault.usual ? judgeUsual(x, fault) : criticize(x, fault)) }
}
