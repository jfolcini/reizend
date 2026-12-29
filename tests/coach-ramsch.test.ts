/**
 * What the coach says in a Ramsch and before one. Every sentence that states something checkable is compared with the
 * position, over random deals played by the computer with a few layouts, and the rules are tried on made-up hands.
 * COACH_CLAIMS=400 runs the long version.
 */
import { afterAll, describe, expect, it } from 'vitest'

import { adviseRamsch, RAMSCH_CLUB } from '../src/ai/ramschPlay.ts'
import type { PlayAdvice } from '../src/ai/types.ts'
import { explainPlay, reviewPlay, situation } from '../src/coach/index.ts'
import { consultRamsch } from '../src/coach/ramsch.ts'
import { contrasts } from '../src/coach/ramschContrast.ts'
import {
  higherOut,
  isWayOut,
  kin,
  lowerOut,
  mineOf,
  type RamschPos,
  readRamsch,
  sameCard,
  worlds,
} from '../src/coach/ramschRead.ts'
import { RAMSCH_MAXIMS } from '../src/coach/ramschRules.ts'
import {
  apply,
  beats,
  type Card,
  deal,
  type GameState,
  isFull,
  isJack,
  isVoid,
  leadOf,
  newGame,
  parseCard,
  parseCards,
  pointsOf,
  RAMSCH,
  type Seat,
  type Suit,
  sumPoints,
  TRUMP,
  toAct,
  toMask,
  viewOf,
} from '../src/engine/index.ts'
import {
  amount,
  type Claim,
  Claims,
  cardsIn,
  sentences,
  suitNamed,
  untidy,
} from './helpers/coach.ts'

const DEALS = Number(process.env['COACH_CLAIMS'] ?? 12)
const NAMES = ['you', 'Renate', 'Jupp'] as const
const QUICK = { ...RAMSCH_CLUB, layouts: 30, atLeast: 30 }

/** Everybody passes. */
function ramsch(seed: number): GameState {
  const dealer = (seed % 3) as Seat
  let g = newGame(seed, dealer, deal(seed, dealer), { kontra: 'off', ramsch: 'plain' })
  while (g.phase === 'bidding') g = apply(g, { type: 'pass' })
  return g
}

// ---------------------------------------------------------------------------------------------------------
// Claims

const S = '(hearts?|spades?|clubs?|diamonds?|jacks?)'
const C = '([♦♥♠♣](?:10|[789QKAJ]))'
const LIST = '((?:[♦♥♠♣]\\w+(?:, | and | or )?)+)'
const kind = (word: string): number => (word.startsWith('jack') ? TRUMP : suitNamed(word))
const first = (text: string): Card => cardsIn(text)[0]!
const held = (p: RamschPos, text: string): boolean =>
  cardsIn(text).every((c) => p.v.hand.includes(c))
const hidden = (p: RamschPos, text: string): boolean =>
  cardsIn(text).every((c) => p.k.unseen.includes(c))
const out = (p: RamschPos, word: string): Card[] =>
  p.k.unseen.filter((c) => leadOf(c, RAMSCH) === kind(word))
const mine = (p: RamschPos, word: string): Card[] => mineOf(p, kind(word) as Suit)
const alone = (p: RamschPos, c: Card): boolean => mineOf(p, leadOf(c, RAMSCH)).length === 1
const over = (p: RamschPos, text: string): number => higherOut(p, first(text)).length
const below = (p: RamschPos, text: string): number => lowerOut(p, first(text)).length
const goesUnder = (p: RamschPos, c: Card): boolean => p.top !== null && !beats(c, p.top, RAMSCH)
const seatOf = (p: RamschPos, name: string): Seat => {
  const i = NAMES.indexOf(name as 'Renate')
  if (i > 0) return i as Seat
  return name.includes('left') ? p.others[0] : p.others[1]
}
const WHO = '(Renate|Jupp|[Tt]he player on your (?:left|right))'
const fact = (pattern: string, holds: Claim<RamschPos>[1]): Claim<RamschPos> => [
  new RegExp(pattern, 'u'),
  holds,
]

const SITUATION: Claim<RamschPos>[] = [
  fact('^You have \\*\\*(\\d+)\\*\\*', (m, p) => p.points[p.me] === Number(m[1])),
  fact(`${WHO} (\\d+)[.,]`, (m, p) => p.points[seatOf(p, m[1]!)] === Number(m[2])),
  fact('^You have the most, so', (_, p) => p.ahead.length === 1 && p.ahead[0] === p.me),
  fact(
    `^For now ${WHO} would pay`,
    (m, p) => p.ahead.length === 1 && p.ahead[0] === seatOf(p, m[1]!),
  ),
  fact('^The top is shared', (_, p) => p.ahead.length === 2),
  fact('^All three are level', (_, p) => new Set(p.points).size === 1),
  fact('^Nobody has any points yet', (_, p) => p.points.every((x) => x === 0)),
  fact('^You lead\\.', (_, p) => p.v.trick.length === 0),
  fact(
    `${WHO} plays next, ${WHO} last`,
    (m, p) => p.others[0] === seatOf(p, m[1]!) && p.others[1] === seatOf(p, m[2]!),
  ),
  fact(
    `^${WHO} is on top with ${C}, (\\w+) points? on the table`,
    (m, p) => seatOf(p, m[1]!) === p.topSeat && first(m[2]!) === p.top && amount(m[3]!) === p.pot,
  ),
  fact('^You play last', (_, p) => p.v.trick.length === 2),
  fact(
    `^${WHO} still plays after you`,
    (m, p) => p.after.length === 1 && p.after[0] === seatOf(p, m[1]!),
  ),
  fact('^Jacks still out: (.+)\\.', (m, p) => toMask(cardsIn(m[1]!)) === toMask(out(p, 'jack'))),
  fact('^No jack is out any more', (_, p) => out(p, 'jack').length === 0),
  fact(`^You can always get under in .+: ${LIST}`, (m, p) =>
    cardsIn(m[1]!).every((c) => p.v.hand.includes(c) && isWayOut(p, c)),
  ),
  fact('^No card of yours is sure to go under', (_, p) => !p.v.hand.some((c) => isWayOut(p, c))),
  fact(
    `^${WHO} has every trick so far`,
    (m, p) => p.tricks[seatOf(p, m[1]!)] === p.v.tricks.length,
  ),
  fact('^You have every trick so far', (_, p) => p.tricks[p.me] === p.v.tricks.length),
  fact(`^${WHO} has no trick yet`, (m, p) => p.tricks[seatOf(p, m[1]!)] === 0),
  fact('^You have no trick yet', (_, p) => p.tricks[p.me] === 0),
  fact(`^${WHO} has no ((?:(?:, | and )?(?:no )?${S})+)\\.$`, (m, p) =>
    [...m[2]!.matchAll(/hearts|spades|clubs|diamonds/g)].every(([s]) =>
      isVoid(p.k, seatOf(p, m[1]!), suitNamed(s)),
    ),
  ),
]

/** In how many of the possible deals does somebody hold higher jacks only, and so has to go over this one? */
const forced = (p: RamschPos, text: string): number => {
  const jack = first(text)
  const deals = worlds(p)
  const mustGo = (hand: readonly Card[]): boolean => {
    const jacks = hand.filter(isJack)
    return jacks.length > 0 && jacks.every((c) => c > jack)
  }
  return deals.filter((w) => p.others.some((s) => mustGo(w[s]))).length / deals.length
}
/** Sentences of the rules and comparisons. What they say about a card has to hold for that card. */
const PLAY: Claim<RamschPos>[] = [
  // The lead.
  fact('^Nobody else has a jack any more', (_, p) => p.jacksOut.length === 0),
  fact(
    `^Somebody nearly always has to go over ${C}`,
    (m, p) => over(p, m[1]!) > 0 && forced(p, m[1]!) >= 0.9,
  ),
  fact(
    `^Usually somebody has to go over ${C}`,
    (m, p) => over(p, m[1]!) > 0 && forced(p, m[1]!) >= 0.6,
  ),
  // The jacks alone "win the trick" in these words. The extremes have sentences of their own.
  fact(`^${C} wins the trick about`, (m, p) => forced(p, m[1]!) > 0.05 && forced(p, m[1]!) < 0.65),
  fact(`^${C} takes every trick it is led to`, (m, p) => !over(p, m[1]!)),
  fact(`${C} is your only ${S}`, (m, p) => held(p, m[1]!) && alone(p, first(m[1]!))),
  fact(`^${LIST} may (?:have to|even) take it`, (m, p) => hidden(p, m[1]!)),
  fact(
    `^${C} is in the middle: ${LIST} may have to take it`,
    (m, p) =>
      below(p, m[1]!) > 0 && cardsIn(m[2]!).every((x) => higherOut(p, first(m[1]!)).includes(x)),
  ),
  fact(`^${C} is your only \\w+ and nothing out there is higher`, (m, p) => !over(p, m[1]!)),
  fact(`^${C} gives the lead away: the one ${S} that is out`, (m, p) => over(p, m[1]!) === 1),
  fact(`^${C} gives the lead away: both ${S} that are out`, (m, p) => over(p, m[1]!) === 2),
  fact(
    `^${C} gives the lead away: all (\\w+) ${S} that are out`,
    (m, p) => amount(m[2]!) > 2 && over(p, m[1]!) === amount(m[2]!),
  ),
  fact(
    `^${C} (?:gives the lead away|is a lead that somebody else has to take)`,
    (m, p) => !below(p, m[1]!),
  ),
  fact(
    `^${C} probably gives the lead away: (\\w+) of the (\\w+) ${S}`,
    (m, p) => over(p, m[1]!) === amount(m[2]!) && kin(p, first(m[1]!)).length === amount(m[3]!),
  ),
  fact(
    `^(?:Keep )?${C}(?: is lower than|:) every (\\w+) that is out`,
    (m, p) =>
      kind(m[2]!) === leadOf(first(m[1]!), RAMSCH) && over(p, m[1]!) > 0 && !below(p, m[1]!),
  ),
  fact(`^Nobody else has a ${S} left`, (m, p) => out(p, m[1]!).length === 0),
  fact(
    `^No ${S} that is out beats ${C}`,
    (m, p) => kind(m[1]!) === leadOf(first(m[2]!), RAMSCH) && !over(p, m[2]!),
  ),
  fact(
    `^No ${S} that is out beats ${C}\\..* with (\\d+) points of your own in it`,
    (m, p) => pointsOf(first(m[2]!)) === Number(m[3]) && p.turn === 0,
  ),
  fact(
    '^(\\w+) tricks? left, and I am on lead',
    (m, p) => p.left === amount(m[1]!) && p.turn === 0,
  ),
  // Following suit.
  fact(`^${C} stays just under ${C}\\. Keep ${LIST} for later`, (m, p) => {
    const c = first(m[1]!)
    const closer = p.legal.filter((x) => x > c && goesUnder(p, x))
    return (
      first(m[2]!) === p.top &&
      goesUnder(p, c) &&
      closer.every((x) => sameCard(p, x, c)) &&
      cardsIn(m[3]!).every((x) => p.v.hand.includes(x) && x < c)
    )
  }),
  fact(`^${C} stays under ${C}`, (m, p) => first(m[2]!) === p.top && goesUnder(p, first(m[1]!))),
  fact(
    `^${C} goes on top, and the trick is probably yours: (\\d+) points`,
    (m, p) =>
      p.after.length > 0 &&
      !goesUnder(p, first(m[1]!)) &&
      p.pot + pointsOf(first(m[1]!)) === Number(m[2]),
  ),
  fact(
    `^${C} takes the trick, (\\d+) points`,
    (m, p) =>
      p.after.length === 0 &&
      !goesUnder(p, first(m[1]!)) &&
      p.pot + pointsOf(first(m[1]!)) === Number(m[2]),
  ),
  fact('^(\\d+) points? (?:is|are) on the table\\.', (m, p) => p.pot === Number(m[1])),
  fact(`^${C} (?:leaves (?:them|it) to|would have stayed under)`, (m, p) =>
    goesUnder(p, first(m[1]!)),
  ),
  fact(
    `(?:leaves (?:them|it) to|points for) ${WHO}`,
    (m, p) => p.after.length === 0 && p.topSeat === seatOf(p, m[1]!),
  ),
  fact('^Only (\\d+) points? on the table so far', (m, p) => p.pot === Number(m[1]) && p.pot <= 4),
  fact(
    `^You (?:cannot get under|have to go over) ${C}`,
    (m, p) => first(m[1]!) === p.top && p.legal.every((c) => !goesUnder(p, c)),
  ),
  fact(
    `Take it with ${C}, which would win any other trick too\\. ${C} can still`,
    (m, p) => !over(p, m[1]!) && over(p, m[2]!) > 0,
  ),
  fact(`^Nothing out there beats any of your ${S}`, (m, p) =>
    mine(p, m[1]!).every((c) => higherOut(p, c).length === 0),
  ),
  fact(
    `^The trick is yours, whatever you play\\. ${C} can still lose one`,
    (m, p) => p.after.length === 0 && p.legal.every((c) => !goesUnder(p, c)) && over(p, m[1]!) > 0,
  ),
  fact(
    `^You had to take this trick, but not with ${C}: ${C} would have cost (\\d+) points? less`,
    (m, p) =>
      p.legal.every((c) => !goesUnder(p, c)) &&
      pointsOf(first(m[1]!)) - pointsOf(first(m[2]!)) === Number(m[3]),
  ),
  fact(
    `if .+ has only ${C}, the trick is theirs`,
    (m, p) => hidden(p, m[1]!) && !goesUnder(p, first(m[1]!)),
  ),
  // Out of the suit.
  fact('^You cannot follow', (_, p) => p.v.hand.every((c) => leadOf(c, RAMSCH) !== p.lead)),
  fact(
    `^Throw ${C} off: (\\d+) points for`,
    (m, p) => pointsOf(first(m[1]!)) === Number(m[2]) && alone(p, first(m[1]!)),
  ),
  fact('who has the most already', (_, p) => p.topSeat !== null && p.ahead.includes(p.topSeat)),
  fact('^No ace and no ten in your hand', (_, p) => !p.v.hand.some(isFull)),
  fact(`^${C} trumps in, and the trick is (probably )?yours, (\\d+) points`, (m, p) => {
    const c = first(m[1]!)
    const certain = p.after.length === 0 || higherOut(p, c).length === 0
    return (
      isJack(c) &&
      p.lead !== TRUMP &&
      !goesUnder(p, c) &&
      p.pot + pointsOf(c) === Number(m[3]) &&
      certain === !m[2]
    )
  }),
  fact(
    '^And you have no small card to get off lead with',
    (_, p) => !p.v.hand.some((c) => isWayOut(p, c)),
  ),
  fact(
    `^(?:Afterwards|Do it while you still have) ${C}`,
    (m, p) => held(p, m[1]!) && isWayOut(p, first(m[1]!)),
  ),
  // One player with every trick.
  fact(
    '^(?:All (\\w+) tricks|Both tricks|The first trick) (?:so far )?(?:are|was) yours',
    (m, p) => p.tricks[p.me] === p.v.tricks.length && (!m[1] || amount(m[1]) === p.v.tricks.length),
  ),
  fact(`^${WHO} has had every trick`, (m, p) => p.tricks[seatOf(p, m[1]!)] === p.v.tricks.length),
  // Comparisons.
  fact(
    `^${C} puts (\\w+) points? of your own into it, ${C} (\\w+)`,
    (m) => pointsOf(first(m[1]!)) === amount(m[2]!) && pointsOf(first(m[3]!)) === amount(m[4]!),
  ),
  fact(
    `you are rid of: (\\d+) with ${C}, (\\w+) with ${C}`,
    (m) => pointsOf(first(m[2]!)) === amount(m[1]!) && pointsOf(first(m[4]!)) === amount(m[3]!),
  ),
  fact(
    `^(?:${C} can still lose the trick, to|Over ${C} somebody may still have to go, with) ${LIST}`,
    (m, p) => cardsIn(m[3]!).every((x) => higherOut(p, first(m[1] ?? m[2]!)).includes(x)),
  ),
  fact(
    `your own card is in it: ${C} counts (\\d+), ${C} (\\w+)`,
    (m) =>
      pointsOf(first(m[1]!)) === Number(m[2]) &&
      pointsOf(first(m[3]!)) === (m[4] === 'nothing' ? 0 : Number(m[4])),
  ),
  fact(
    `^${C} is the card that catches a trick later: (\\w+) ${S} (?:is|are) still out below it, below ${C} (?:only )?(\\w+)`,
    (m, p) =>
      below(p, m[1]!) === amount(m[2]!) &&
      below(p, m[4]!) === amount(m[5]!) &&
      amount(m[2]!) > amount(m[5]!),
  ),
  fact(
    '^You take this one on purpose: (\\w+) points? on the table',
    (m, p) => p.pot === amount(m[1]!),
  ),
  fact(
    `^You hold (\\w+) ${S} and (\\w+) ${S}`,
    (m, p) => mine(p, m[2]!).length === amount(m[1]!) && mine(p, m[4]!).length === amount(m[3]!),
  ),
  fact(`^You have only (\\w+) ${S}`, (m, p) => mine(p, m[2]!).length === amount(m[1]!)),
  fact(`^${C} stands alone`, (m, p) => alone(p, first(m[1]!))),
  fact(`^${C} still has ${LIST} beside it`, (m, p) =>
    cardsIn(m[2]!).every(
      (c) => p.v.hand.includes(c) && c < first(m[1]!) && c >> 3 === first(m[1]!) >> 3,
    ),
  ),
  fact('^With (\\w+) jacks still out', (m, p) => p.jacksOut.length === amount(m[1]!)),
  fact(
    `^(\\w+) ${S} are still out, but (?:only )?(\\w+) ${S}`,
    (m, p) => out(p, m[2]!).length === amount(m[1]!) && out(p, m[4]!).length === amount(m[3]!),
  ),
  fact(`^${C} and ${C} do the same job`, (m, p) => {
    const [a, b] = [first(m[1]!), first(m[2]!)]
    return !p.k.unseen.some((x) => x >> 3 === a >> 3 && x > Math.min(a, b) && x < Math.max(a, b))
  }),
  fact(
    `^${C} does the same job as ${C} and costs (\\d+) points? less`,
    (m) => pointsOf(first(m[2]!)) - pointsOf(first(m[1]!)) === Number(m[3]),
  ),
  fact(
    `^${C} protects ${C}`,
    (m, p) =>
      held(p, `${m[1]} ${m[2]}`) && first(m[1]!) >> 3 === first(m[2]!) >> 3 && isFull(first(m[2]!)),
  ),
  // The thoughts.
  fact(`^No ${S} in my hand`, (m, p) => mine(p, m[1]!).length === 0),
  fact(`^${C} is on top\\. What`, (m, p) => first(m[1]!) === p.top),
  fact(
    '^I have (\\d+) points, more than the others',
    (m, p) => p.points[p.me] === Number(m[1]) && p.ahead.length === 1 && p.ahead[0] === p.me,
  ),
  fact('and nobody has more', (_, p) => p.ahead.length > 1 && p.ahead.includes(p.me)),
  fact('^(\\w+) tricks? (?:are|is) left', (m, p) => p.left === amount(m[1]!)),
]

const claims = new Claims()

interface Decision {
  p: RamschPos
  a: PlayAdvice
  where: string
}
/** Plays deals and stops at every decision. */
function* decisions(from: number, deals: number): Generator<Decision> {
  for (let i = 0; i < deals; i++) {
    let g = ramsch(from + i)
    while (g.phase !== 'done') {
      const v = viewOf(g, toAct(g)!)
      const a = adviseRamsch(v, QUICK)
      // Names are given from the chair of seat 0, like in the app.
      const p = readRamsch(v, v.seat === 0 ? NAMES : null)
      yield { p, a, where: `deal ${from + i}, trick ${g.tricks.length + 1}, seat ${v.seat}` }
      // Now and then a worse card, so that the positions are not all those of good play.
      const pick = a.options[(i + g.tricks.length) % 7 === 3 ? 1 : 0] ?? a.options[0]!
      g = apply(g, { type: 'play', card: pick.card })
    }
  }
}

/** Everything the rules say here, whether the simulation agrees or not. */
const ofTheRules = (p: RamschPos): string[] =>
  consultRamsch(p).flatMap(({ hit }) => [
    ...hit.pro.flatMap((c) => [hit.why(c), ...(hit.think?.(c) ?? [])]),
    ...hit.con.map((c) => hit.but?.(c) ?? ''),
  ])
/** Everything the comparisons say about the best card and any other one, in both directions. */
const ofTheComparisons = (p: RamschPos, best: Card): string[] =>
  p.legal
    .flatMap((c) =>
      sameCard(p, c, best) ? [] : [...contrasts(p, best, c), ...contrasts(p, c, best)],
    )
    .flatMap((x) => [x.text, x.think])

describe('a Ramsch', () => {
  afterAll(() => {
    if (process.env['COACH_CLAIMS']) console.log(claims.report())
  })

  it(`is described and explained truly in ${DEALS} deals`, { timeout: 3_600_000 }, () => {
    const [notes, criticisms] = [
      { all: 0, bare: 0 },
      { all: 0, bare: 0 },
    ]
    const openings = new Set<string>()
    for (const { p, a, where } of decisions(9000, DEALS)) {
      const names = p.names ?? undefined
      const facts = situation(p.v, names)
      expect(facts.length).toBeGreaterThanOrEqual(3)
      expect(facts.length).toBeLessThanOrEqual(6)
      claims.check([...facts, ...sentences(facts)], SITUATION, p, where)

      const said =
        p.legal.length > 1 ? [...ofTheRules(p), ...ofTheComparisons(p, a.options[0]!.card)] : []
      const note = explainPlay(p.v, a, names)
      expect(explainPlay(p.v, a, names)).toEqual(note)
      const texts = [...said.filter(Boolean), ...note.reasons.map((r) => r.text), ...note.thinking]
      if (note.reasons.length > 0) {
        notes.all++
        if (['numbers', 'exception'].includes(note.reasons[0]!.id)) notes.bare++
        if (p.v.tricks.length === 0) openings.add(note.reasons[0]!.text)
      }
      for (const o of a.options) {
        const r = reviewPlay(p.v, o.card, a, names)
        texts.push(r.text)
        if (r.verdict === 'best' || r.verdict === 'good') continue
        criticisms.all++
        expect(r.better).not.toBe(o.card)
        if (/There is no rule behind it|^Better was \S+( (On average|It makes).*)?$/.test(r.text))
          criticisms.bare++
      }
      claims.check([...texts, ...sentences(texts)], PLAY, p, where)
      for (const text of [...facts, note.headline, ...texts]) {
        if (untidy(text)) throw new Error(`${where}: ${untidy(text)} in "${text}"`)
        expect(text).not.toMatch(/\bshov|\bsimply\b|\bpass(es|ed)? (it|them|the skat) on/i)
      }
    }
    expect(claims.problems()).toEqual([])
    // Nearly every note says why, and the reasons are not always the same.
    expect(notes.bare / notes.all).toBeLessThan(0.05)
    expect(criticisms.bare / criticisms.all).toBeLessThan(0.05)
    expect(openings.size).toBeGreaterThan(DEALS)
  })
})

// ---------------------------------------------------------------------------------------------------------
// The rules on made-up hands

/**
 * A position in which seat 0 is to move: my cards, what lies on the table, and what has been played before, trick by trick
 * and all of it taken by whoever led to this trick. The cards nobody has seen are spread over the others and the skat.
 */
/** `taker` has won all the tricks that are gone. Without one it was whoever leads now. */
function position(mineNow: string, table = '', gone = '', taker?: Seat): RamschPos {
  const [hand, trick, played] = [parseCards(mineNow), parseCards(table), parseCards(gone)]
  const leader = ((3 - trick.length) % 3) as Seat
  const seen = new Set([...hand, ...trick, ...played])
  const rest = Array.from({ length: 32 }, (_, c) => c).filter((c) => !seen.has(c))
  const need = (s: Seat): number => hand.length - ((s - leader + 3) % 3 < trick.length ? 1 : 0)
  const left = rest.splice(0, need(1))
  const right = rest.splice(0, need(2))
  const tricks = Array.from({ length: played.length / 3 }, (_, i) => {
    const cards = played.slice(3 * i, 3 * i + 3) as [Card, Card, Card]
    return { leader, cards, winner: taker ?? leader, points: sumPoints(cards) }
  })
  const g: GameState = {
    ...ramsch(1),
    hands: [hand, left, right],
    skat: [rest[0]!, rest[1]!],
    leader,
    trick,
    tricks,
  }
  return readRamsch(viewOf(g, 0), NAMES)
}
const card = (c: string): Card => parseCard(c)
const rule = (p: RamschPos, id: string) => consultRamsch(p).find((f) => f.maxim.id === id)?.hit

describe('the review of a card in a Ramsch', () => {
  /** Made-up numbers: scores in points on the sheet, the first card is the best. */
  const advised = (p: RamschPos, order: string, gap: number): PlayAdvice => {
    const named = parseCards(order)
    const ranked = [...named, ...p.legal.filter((c) => !named.includes(c))]
    return {
      samples: 400,
      options: ranked.map((c, i) => ({
        card: c,
        win: 0.7 - 0.02 * i,
        points: 20 + 5 * i,
        score: -gap * i,
      })),
    }
  }

  it('is never red for the usual card, and says why another one is better this time', () => {
    // ♣7 gets off lead, as the rule says. The simulation would rather cash a heart first.
    const gone = 'D9 DQ DK D10 DA H10 S9 SQ SK S10 SA C9 CQ CK CA DJ SJ CJ'
    const p = position('HA HK C8 C7', '', gone, 1)
    expect(rule(p, 'ramsch-way-out')?.pro).toContain(card('C7'))
    const r = reviewPlay(p.v, card('C7'), advised(p, 'HK C7', 25), NAMES)
    expect(['good', 'slip']).toContain(r.verdict)
    expect(r.text).toMatch(/^The usual card\. This time ♥K /)
    expect(r.better).toBe(card('HK'))
    expect(r.broke ?? []).toEqual([])
  })

  it('names the card that costs, not the one that was praised', () => {
    const p = position('SJ C10 CK DA D8', 'S9')
    const r = reviewPlay(p.v, card('CK'), advised(p, 'C10 CK', 20), NAMES)
    expect(r.text).toMatch(/^Better was ♣10\./)
    expect(r.text).toContain('Your ♣K costs you about 5 points on average.')
  })
})

describe('the rules of a Ramsch', () => {
  it('have different ids and belong to the level of the pub', () => {
    expect(new Set(RAMSCH_MAXIMS.map((x) => x.id)).size).toBe(RAMSCH_MAXIMS.length)
    for (const x of RAMSCH_MAXIMS) {
      expect(x.level).toBe('ramsch')
      expect(untidy(x.rule)).toBeNull()
    }
  })

  it('cash what wins anyway while it is cheap, the cheapest card first', () => {
    // ♥A ♥K ♥Q win, ♣7 gets off lead, and both others still have small hearts.
    const gone = 'D9 DQ DK D10 DA DJ S9 SQ SK S10 SA SJ CQ CK CA CJ HJ H10'
    const p = position('HA HK HQ C7', '', gone, 1)
    const hit = rule(p, 'ramsch-cash-while-cheap')
    expect(hit?.pro).toEqual([card('HQ')])
    expect(hit?.why(card('HQ'))).toBe(
      '♥A, ♥K and ♥Q win their tricks anyway. Take one with ♥Q now, while both others still have to follow with small hearts, and keep ♣7 to get out afterwards.',
    )
  })

  it('keep the jacks out of the lead', () => {
    const middle = rule(position('HJ C10 CK CQ S9 S8 H9 H7 D9 D7'), 'ramsch-keep-the-jack')
    expect(middle?.pro).toEqual([])
    expect(middle?.con).toEqual([card('HJ')])
    // The usual case comes first: ♣J always wins, ♠J often, and over the red ones somebody nearly always has to go.
    const warning = (jack: string): string | undefined =>
      rule(position(`${jack} C10 CK CQ S9 S8 H9 H7 D9 D7`), 'ramsch-keep-the-jack')?.but?.(
        card(jack),
      )
    expect(warning('CJ')).toMatch(/^♣J takes every trick it is led to/)
    expect(warning('SJ')).toMatch(
      /^♠J wins the trick about .* Wait until a higher jack is on the table/,
    )
    expect(warning('HJ')).toMatch(
      /^Usually somebody has to go over ♥J, and that way off lead you need at the end/,
    )
    expect(warning('DJ')).toMatch(/^Somebody nearly always has to go over ♦J/)
  })

  it('stay under with the highest card that fits', () => {
    const p = position('CK C9 C7 SA S9 H9 H7 D9 D7 DJ', 'C10')
    const hit = rule(p, 'ramsch-highest-under')
    expect(hit?.pro).toEqual([card('CK')])
    expect(hit?.why(card('CK'))).toBe('♣K stays just under ♣10. Keep ♣9 and ♣7 for later.')
  })

  it('do not call one of two equal cards the highest', () => {
    // Nobody can hold a card between the eight and the nine.
    const p = position('CK C9 C8 SA S9 H9 H7 D9 D7 DJ', 'CQ')
    expect(rule(p, 'ramsch-highest-under')).toBeUndefined()
    expect(rule(p, 'ramsch-stay-under')?.pro.toSorted()).toEqual([card('C8'), card('C9')])
  })

  it('take a trick with the high card only if it would win every other trick too', () => {
    // The ace can never lose, the king can: the ace goes.
    const sure = position('CA CK SA S9 H9 H7 D9 D7 DJ HJ', 'C7 CQ')
    expect(rule(sure, 'ramsch-take-it-high')?.pro).toEqual([card('CA')])
    // The ten can still lose to the ace, so it is not worth ten points to be rid of it.
    const both = position('C10 CK SA S9 H9 H7 D9 D7 DJ HJ', 'C7 CQ')
    expect(rule(both, 'ramsch-take-it-high')).toBeUndefined()
    expect(rule(both, 'ramsch-take-it-cheap')?.pro).toEqual([card('CK')])
    // Somebody still plays: even the king may be beaten in this very trick.
    const middle = position('CA CK SA S9 H9 H7 D9 D7 DJ HJ', 'CQ')
    expect(rule(middle, 'ramsch-take-it-high')).toBeUndefined()
  })

  it('throw an ace or ten off, first the one that stands alone', () => {
    const p = position('SA HA H8 H7 D9 D8 D7 DJ HJ SJ', 'CK CQ')
    expect(rule(p, 'ramsch-throw-full')?.pro).toEqual([card('SA')])
    expect(contrasts(p, card('SA'), card('HA'))[0]?.text).toMatch(
      /^♠A stands alone\. ♥A still has ♥8 and ♥7 beside it/,
    )
  })

  it('count the jacks against you before they send you after all ten tricks', () => {
    const pulled = position('CA C10 SA S10 HA H10 D7', '', 'CJ HJ DJ SJ DA DK CK CQ C9')
    expect(rule(pulled, 'ramsch-go-for-the-march')?.pro).not.toContain(card('D7'))
    // The same kind of hand, but four jacks are out and somebody will trump in.
    const loose = position('CA C10 SA S10 HA H10 D7', '', 'CK CQ C9 SK SQ S9 HK HQ H9')
    expect(rule(loose, 'ramsch-go-for-the-march')).toBeUndefined()
  })
})
