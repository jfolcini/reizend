/**
 * Is it true what the coach says? Every rule is asked about every position of random deals, and every sentence that
 * states something checkable is compared with the position. The list grew out of a referee's report: each entry stands
 * for a sentence that was once said when it was not true.
 * COACH_CLAIMS=1500 runs the long version.
 */
import { afterAll, describe, expect, it } from 'vitest'

import { adviseBid, adviseDeclare, adviseSkat } from '../src/ai/bidding.ts'
import { bidAction, SimpleAi } from '../src/ai/simple.ts'
import type { BidAdvice, DeclareAdvice } from '../src/ai/types.ts'
import {
  type BidPlan,
  bidPlan,
  explainBid,
  explainDeclare,
  explainPlay,
  explainSkat,
  reviewDeclare,
  situation,
} from '../src/coach/index.ts'
import { consult } from '../src/coach/play.ts'
import { after, higherOut, isBoss, type Pos, read, sideSuits } from '../src/coach/read.ts'
import {
  apply,
  type Card,
  type Contract,
  contract,
  DECK,
  type Game,
  type GameState,
  GRAND,
  gameValue,
  isFull,
  isTrump,
  isVoid,
  leadOf,
  legalBidActions,
  minimumCall,
  NULL,
  newGame,
  nullHoles,
  nullRank,
  type Seat,
  type Suit,
  sumPoints,
  toAct,
  type View,
  viewOf,
} from '../src/engine/index.ts'
import { amount, type Claim, Claims, cardsIn, sentences, suitNamed } from './helpers/coach.ts'
import { played } from './properties/arbitraries.ts'
import { forAll } from './properties/property.ts'

const DEALS = Number(process.env['COACH_CLAIMS'] ?? 50)
const TWO_THIRDS = 2 / 3

const claims = new Claims()

// -- the auction --------------------------------------------------------------------------------------------

interface Auction {
  v: View
  a: BidAdvice
  plan: BidPlan
  next: number
  headline: string
}
const numbers = (text: string): number[] =>
  [...text.matchAll(/\((\d+)\)/g)].map((m) => Number(m[1]))
/** In how many of the 231 skats is this game worth less than the bid? */
const tooHigh = (hand: readonly Card[], game: Game, bid: number): number => {
  const unseen = DECK.filter((c) => !hand.includes(c))
  let bad = 0
  let all = 0
  for (let i = 0; i < unseen.length; i++)
    for (let j = i + 1; j < unseen.length; j++, all++)
      if (gameValue([...hand, unseen[i]!, unseen[j]!], contract(game)).value < bid) bad++
  return Math.round((100 * bad) / all)
}
const withSkat = (x: Auction, g: Game): number =>
  g === NULL ? 23 : gameValue(x.v.hand, contract(g)).value
/** What the hand game is worth that the coach has in mind, counted from the cards. */
const byHand = (x: Auction): number => {
  const g = x.a.hand!.game
  return g === NULL ? x.a.hand!.value : gameValue(x.v.hand, contract(g, { hand: true })).value
}
/** Is there a way to go on with the same cards: from the hand, or a Null with open cards? */
const farther = (x: Auction): boolean =>
  (x.plan.further?.value ?? 0) >= x.next && x.plan.covers < x.next
const AUCTION: Claim<Auction>[] = [
  // The most important one: nobody is told that a hand worth 20 may go to 30.
  [/^Say .*up to (\d+)$/, (m, x) => Number(m[1]) <= x.plan.covers && Number(m[1]) > x.next],
  [
    /^(Say|Play for) /,
    (_, x) =>
      x.next <= x.plan.covers ||
      /only if you dare|with open cards|only from the hand/.test(x.headline),
  ],
  [
    /only if you dare, .* covers? (\d+)$/,
    (m, x) => Number(m[1]) === x.plan.covers && x.next > x.plan.covers && !farther(x),
  ],
  // The last number for these cards: the computer goes no further either, and there is no hand game behind it.
  [/, no further$/, (_, x) => x.next === Math.min(x.a.limit, x.plan.covers) && !farther(x)],
  [/covers? no more$/, (_, x) => x.next === x.plan.covers && x.a.limit > x.plan.covers],
  // Nor to a limit that rests on a count which the same note calls too small.
  [/^Say .*up to|, no further$|covers? no more$|^Play for 18$/, (_, x) => !x.plan.thin],
  // Above what the skat can cover: only from the hand, and only if the cards are worth it without help.
  [
    /, if you are ready to play from the hand$/,
    (_, x) =>
      withSkat(x, x.a.hand!.game) < x.next && x.next <= byHand(x) && x.a.hand!.win >= TWO_THIRDS,
  ],
  [/, but .* only from the hand$/, (_, x) => x.plan.covers < x.next && x.next <= byHand(x)],
  [/, the end with the skat$/, (_, x) => x.next === x.plan.covers && byHand(x) > x.next],
  [/, if you are ready to play with open cards$/, (_, x) => x.next > 23 && x.next <= 46],
  [
    /That is the end with the skat\. From the hand .* would be worth (\d+) and win about (\d+)%/,
    (m, x) =>
      Number(m[1]) === byHand(x) &&
      Number(m[2]) === Math.round(100 * x.a.hand!.win) &&
      x.a.games.every((g) => g.win < 0.5 || Math.min(g.limit, g.value) <= x.plan.covers),
  ],
  [
    /^With the skat .* worth only (\d+), too little for (\d+)/,
    (m, x) => Number(m[1]) === withSkat(x, x.a.hand!.game) && Number(m[2]) === x.next,
  ],
  [/From the hand it would be (\d+)\./, (m, x) => Number(m[1]) === byHand(x) && x.next > byHand(x)],
  [
    /Above 23 it works only with open cards: worth 46, but then it wins about (\d+)% instead of (\d+)%/,
    (m, x) => Number(m[1]) <= Number(m[2]) && x.plan.best.open !== undefined,
  ],
  [/do not fight for it|but it is close|worth a look, not a fight/, (_, x) => x.plan.thin],
  [
    /by itself it is not/,
    (_, x) => x.plan.thin && !/up to|no further|covers no more/.test(x.headline),
  ],
  [
    /so this is a game|usually bring the rest/,
    (_, x) => x.plan.best.limit > 0 && x.plan.best.win > 0.6,
  ],
  // The rule promises about 70% from the mark on.
  [/less often than the rule promises/, (_, x) => x.plan.best.win < 0.7],
  [
    /you still have the choice between (.+), and that is what speaks for a bid/,
    (m, x) => numbers(m[1]!).length > 1 && numbers(m[1]!).every((n) => n >= x.next),
  ],
  [
    /Only (.+) would still cover (\d+)/,
    (m, x) =>
      Number(m[2]) === x.next && x.next > x.a.limit && numbers(m[1]!).every((n) => n >= x.next),
  ],
  [
    /In (\d+)% of all deals a bid of (\d+) turns out too high/,
    (m, x) => Math.max(1, tooHigh(x.v.hand, x.plan.best.game, Number(m[2]))) === Number(m[1]),
  ],
  [
    /the rule does not (?:even )?see (.+) behind your ace/,
    (m, x) =>
      cardsIn(m[1]!).every((c) =>
        [4, 5, 6].filter((r) => r > c % 8).every((r) => x.v.hand.includes((c >> 3) * 8 + r)),
      ),
  ],
  [
    /^Worth (\d+)\. So (\d+) is my limit/,
    (m, x) => m[1] === m[2] && Number(m[1]) === x.plan.covers,
  ],
  [/^(\d+) is as far as I go/, (m, x) => Number(m[1]) <= x.plan.covers],
  [/Up to there I am safe/, (_, x) => x.a.limit > x.plan.covers],
  [/no gaps/, (_, x) => nullHoles(x.v.hand).length === 0],
  [/nothing else here gets there either/, (_, x) => x.a.games.every((g) => g.win < TWO_THIRDS)],
  [/nothing to gain by bidding/, (_, x) => x.a.limit === 0 && x.plan.best.win < 0.7],
  [/More than the hand is worth/, (_, x) => x.next > x.plan.covers],
  [/That is past my limit/, (_, x) => x.next > x.a.limit && x.next <= x.plan.covers],
  [
    /worth (\d+), but it wins less often, about (\d+)%/,
    (m, x) => Number(m[1]) > x.plan.covers && Number(m[2]) < Math.round(100 * x.plan.best.win),
  ],
]

/** Which numbers the word in question is about, as the coach sees it. */
const inQuestion = (v: View): number =>
  v.bidding.stage === 'fore-alone'
    ? 18
    : legalBidActions(v.bidding).some((a) => a.type === 'hold')
      ? v.bidding.value
      : (minimumCall(v.bidding) ?? 999)

// -- before the first card ----------------------------------------------------------------------------------

interface Naming {
  v: View
  a: DeclareAdvice
  game: Game
  put: readonly Card[]
}
/** The defenders can still beat every card I hold in this side suit. */
const open = (x: Naming, s: Suit): boolean => {
  const mine = x.v.hand.filter((c) => !x.put.includes(c) && leadOf(c, x.game) === s)
  if (mine.length === 0) return false
  const top = Math.max(...mine)
  for (let c = top + 1; c < s * 8 + 7; c++) if (!x.put.includes(c)) return true
  return false
}
const sidesOf = (g: Game): Suit[] => ([0, 1, 2, 3] as Suit[]).filter((s) => s !== g)
const NAMING: Claim<Naming>[] = [
  [/but it wins (\d+)% of the time instead of (\d+)%/, (m) => Number(m[1]) < Number(m[2])],
  [/nothing here wins two times out of three/, (_, x) => x.a.options[0]!.win < TWO_THIRDS],
  [
    /^Then I need (\d+) more/,
    (m, x) => Number(m[1]) === 61 - sumPoints(x.put) && x.a.options[0]!.value >= x.v.bid,
  ],
  [
    /^Only Schneider covers my bid, so I need (\d+) more/,
    (m, x) =>
      Number(m[1]) === 90 - sumPoints(x.put) &&
      gameValue(x.v.hand, x.a.options[0]!.contract).value < x.v.bid &&
      gameValue(x.v.hand, x.a.options[0]!.contract, { schneider: true }).value >= x.v.bid,
  ],
  [
    /^Only in (\w+) do the defenders still hold the highest card/,
    (m, x) =>
      sidesOf(x.game).every(
        (s) =>
          open({ ...x, game: x.game === GRAND ? GRAND : x.game }, s) === (s === suitNamed(m[1]!)),
      ),
  ],
  [
    /^Every side suit I hold has its ace/,
    (_, x) =>
      sidesOf(x.game).every(
        (s) => x.v.hand.includes(s * 8 + 6) || !x.v.hand.some((c) => leadOf(c, x.game) === s),
      ),
  ],
  [/There is little to lose/, () => false],
  [
    /is still in your hand.* with ([♦♥♠♣]A) out/u,
    (m, x) => {
      const ace = cardsIn(m[1]!)[0]!
      return !x.put.includes(ace) && !x.v.hand.includes(ace)
    },
  ],
  [/it is the highest one left/, (_, x, text) => x.v.hand.includes(cardsIn(text)[1]!)],
]
const REVIEWED: Claim<{ v: View; c: Contract; best: DeclareAdvice['options'][number] }>[] = [
  [
    /lost unless Schneider saves you/,
    (_, x) => gameValue(x.v.hand, x.c, { schneider: true }).value >= x.v.bid,
  ],
  [
    /not even Schneider would save it/,
    (_, x) => gameValue(x.v.hand, x.c, { schneider: true }).value < x.v.bid,
  ],
  [/it wins about (\d+)% of the time, \D+ (\d+)%/, (m) => Number(m[1]) > Number(m[2])],
  [/it is worth (\d+) instead of (\d+)/, (m) => Number(m[1]) > Number(m[2])],
  [
    /less often, (\d+)% against (\d+)%, but it is worth (\d+) instead of (\d+)/,
    (m) => Number(m[1]) <= Number(m[2]) && Number(m[3]) > Number(m[4]),
  ],
  [/Neither game wins two times out of three/, (_, x) => x.best.win < TWO_THIRDS],
  [
    /gives you (\w+) trumps, .* only (\w+)\. Length/,
    (_, x) =>
      x.v.hand.filter((c) => isTrump(c, x.best.contract.game)).length >
      x.v.hand.filter((c) => isTrump(c, x.c.game)).length,
  ],
  [/Now every suit you hold/, () => false],
]

// -- card play ----------------------------------------------------------------------------------------------

const next = (p: Pos): Seat => p.k.playersAfter[0]!
const lengths = (p: Pos): number[] =>
  sideSuits(p)
    .map((s) => s.mine.length)
    .filter((n) => n > 0)
const PLAY: Claim<Pos>[] = [
  [/they have at least (\d+)/, (m, p) => Number(m[1]) >= p.theirTarget],
  [/keeps it open/, (_, p) => p.theirs < p.theirTarget],
  [
    /^If this one goes, it is over/,
    (_, p) =>
      p.legal
        .map((c) => after(p, c))
        .filter((a) => a.lost)
        .every((a) => p.theirs + a.pot >= p.theirTarget),
  ],
  // Only the last higher jack makes the fulls safe.
  [
    /costs you 2 points, and (.*) stays? out of danger/,
    (m, p) => cardsIn(m[1]!).every((f) => higherOut(p, f).length <= 1),
  ],
  [/cannot pull all/, (_, p) => p.trumps.length < p.trumpsOut.length],
  [/If I draw them all, I have none left/, (_, p) => p.trumps.length < p.trumpsOut.length],
  [/Both have to follow in (\d+)%/, (m) => Number(m[1]) >= 50],
  [/probably still has (\w+), so/, (m, p) => !isVoid(p.k, next(p), p.lead!) && m[1]!.length > 0],
  [/may be out of \w+ too\. Only/, (_, p) => !isVoid(p.k, next(p), p.lead!)],
  [/is out of \w+ too\. Only/, (_, p) => isVoid(p.k, next(p), p.lead!)],
  [/^([♦♥♠♣]\w+) is the highest \w+ left/u, (m, p) => isBoss(p, cardsIn(m[1]!)[0]!)],
  [/nobody can trump it|No trump can stop/, (_, p) => p.solo],
  [/nothing out there beats ([♦♥♠♣]\w+)/u, (m, p) => isBoss(p, cardsIn(m[1]!)[0]!)],
  [/more now, but .* do more for you later/, () => false],
  [/low cards are your weapons|for the attack/, (_, p) => !isVoid(p.k, p.decl, p.lead!)],
  [/only hardly ever/, () => false],
  [
    /^My shortest is (\w+):/,
    (m, p) => p.suits[suitNamed(m[1]!)].mine.length === Math.min(...lengths(p)),
  ],
  [
    /The shortest suit nobody has touched is (\w+):/,
    (m, p) =>
      p.suits[suitNamed(m[1]!)].mine.length ===
      Math.min(
        ...sideSuits(p)
          .filter((s) => s.mine.length > 0 && !s.rounds)
          .map((s) => s.mine.length),
      ),
  ],
  [
    /your long suit, (\w+)/,
    (m, p) => p.suits[suitNamed(m[1]!)].mine.length === Math.max(...lengths(p)),
  ],
  [
    /your short suit, (\w+)/,
    (m, p) => p.suits[suitNamed(m[1]!)].mine.length === Math.min(...lengths(p)),
  ],
  [/that makes 21 in one trick/, (_, p) => p.need <= 21],
  [/One full will not do/, () => false],
  [/like ([♦♥♠♣]\w+)\.$/u, (m, _p, text) => cardsIn(text)[0] !== cardsIn(m[1]!)[0]],
  [/keeps the declarer below 31\b(?! in tricks)/, () => false],
  [/you win the battle of length/, () => false],
]

// Plain facts about the position, checked sentence by sentence.
const S = '(hearts?|spades?|clubs?|diamonds?)'
const C = '([♦♥♠♣](?:10|[789QKAJ]))'
const fact = (pattern: string, holds: Claim<Pos>[1]): Claim<Pos> => [
  new RegExp(pattern, 'u'),
  holds,
]
const mine = (p: Pos, suit: string): number => p.suits[suitNamed(suit)].mine.length
const alone = (p: Pos, card: string): boolean =>
  isTrump(cardsIn(card)[0]!, p.game) ||
  p.suits[leadOf(cardsIn(card)[0]!, p.game) as Suit].mine.length === 1
const unseen = (p: Pos, text: string): boolean => cardsIn(text).every((c) => p.k.unseen.includes(c))
const lastSeat = (p: Pos): Seat => p.k.playersAfter.at(-1)!
const FACTS: Claim<Pos>[] = [
  fact(
    `^(\\w+) trumps are still out and ${C} beats them all`,
    (m, p) => p.trumpsOut.length === amount(m[1]!) && isBoss(p, cardsIn(m[2]!)[0]!),
  ),
  fact('^(\\w+) trumps? (?:are|is) still out', (m, p) => p.trumpsOut.length === amount(m[1]!)),
  fact(
    `^(\\w+) ${S} (?:are|is) still out`,
    (m, p) => p.suits[suitNamed(m[2]!)].out.length === amount(m[1]!),
  ),
  fact('^(?:Only )?(\\w+) points? (?:are |is )?on the table', (m, p) => p.pot === amount(m[1]!)),
  fact(`^You are out of ${S}`, (m, p) => mine(p, m[1]!) === 0),
  fact(`and you are out of ${S}: trump it`, (m, p) => mine(p, m[1]!) === 0),
  fact(`^The declarer (?:has no|is out of) ${S}`, (m, p) => isVoid(p.k, p.decl, suitNamed(m[1]!))),
  fact(`^Your partner (?:has no|is out of) ${S}`, (m, p) =>
    isVoid(p.k, p.partner!, suitNamed(m[1]!)),
  ),
  fact(`${C} is (?:your|my) (?:only|last) ${S}`, (m, p) => alone(p, m[1]!)),
  fact(`I hold (\\w+) ${S}`, (m, p) => mine(p, m[2]!) === amount(m[1]!)),
  fact(`[Yy]ou hold (?:only )?(\\w+) ${S}`, (m, p) => mine(p, m[2]!) === amount(m[1]!)),
  fact('^The defenders have no trumps left', (_, p) => p.trumpsOut.length === 0 || foesDry(p)),
  fact(
    '^The declarer has no trumps left',
    (_, p) => p.trumpsOut.length === 0 || isVoid(p.k, p.decl, 4),
  ),
  fact(`^${C} is gone`, (m, p) => !unseen(p, m[1]!) && !p.hand.includes(cardsIn(m[1]!)[0]!)),
  fact('^((?:[♦♥♠♣]\\w+(?:, | and )?)+) (?:is|are) still out', (m, p) => unseen(p, m[1]!)),
  fact(`^Nobody has a higher ${S} than ${C}`, (m, p) => {
    const c = cardsIn(m[2]!)[0]!
    return !p.k.unseen.some((x) => leadOf(x, p.game) === suitNamed(m[1]!) && x > c)
  }),
  fact('^(?:I|You) play last', (_, p) => p.last),
  fact('^The declarer plays last', (_, p) => lastSeat(p) === p.decl),
  fact(
    '^The declarer (?:has already played|has played)',
    (_, p) => p.turn > 0 && p.foesAfter.length === 0,
  ),
  fact('^The declarer still (?:plays|has to play)', (_, p) => p.foesAfter.includes(p.decl)),
  fact('(?:my|your|Your) partner still plays', (_, p) => p.partnerAfter),
  fact('(?:my|your|Your) partner plays next', (_, p) => next(p) === p.partner),
  fact('[Tt]he declarer (?:plays next|sits in the middle)', (_, p) => next(p) === p.decl),
  // Null, with its own order of the ranks.
  fact(`^${C} is your only card that stays under ${C}`, (m, p) => {
    const top = cardsIn(m[2]!)[0]!
    const under = p.legal.filter((c) => leadOf(c, p.game) === p.lead && nullRank(c) < nullRank(top))
    return under.length === 1 && under[0] === cardsIn(m[1]!)[0]
  }),
  fact(`Nothing in ${S} is lower than ${C}|every \\w+ out there is higher`, (_m, p, text) => {
    const c = cardsIn(text)[0]!
    return !p.k.unseen.some(
      (x) => leadOf(x, p.game) === leadOf(c, p.game) && nullRank(x) < nullRank(c),
    )
  }),
  fact('^You need (\\d+) more', (m, p) => p.need === Number(m[1])),
  fact('^The (?:declarer has|defenders have) (\\d+), with', (m, p) => p.theirs === Number(m[1])),
]
const foesDry = (p: Pos): boolean =>
  ([0, 1, 2] as Seat[]).every((s) => s === p.me || s === p.partner || isVoid(p.k, s, 4))

/** Rules whose condition is part of what they teach. */
function conditions(p: Pos, id: string, pro: readonly Card[]): void {
  const jacks = p.trumps.filter((c) => c % 8 === 7).length
  if (id === 'draw-from-below' || id === 'keep-the-old-man') expect(jacks).toBeLessThan(2)
  if (id === 'no-full-into-a-jack') for (const c of pro) expect(isFull(c)).toBe(true)
}

describe('what the coach says is true', () => {
  afterAll(() => {
    if (process.env['COACH_CLAIMS']) console.log(claims.report())
  })

  it(`in the auction and before the first card, ${DEALS * 2} deals`, { timeout: 3_600_000 }, () => {
    for (let i = 0; i < DEALS * 2; i++) {
      const seed = 40000 + i
      let g: GameState = newGame(seed, (i % 3) as Seat)
      while (g.phase === 'bidding') {
        const v = viewOf(g, toAct(g)!)
        const a = adviseBid(v)
        const note = explainBid(v, a)
        const number = inQuestion(v)
        const plan = bidPlan(v, a, number)!
        const texts = [note.headline, ...note.reasons.map((r) => r.text), ...note.thinking]
        const said: Auction = { v, a, plan, next: number, headline: note.headline }
        claims.check(texts, AUCTION, said, `auction ${seed}`)
        g = apply(g, bidAction(v, a.limit))
      }
      if (g.phase !== 'skat') continue
      const v0 = viewOf(g, toAct(g)!)
      const hand = adviseSkat(v0)
      const skatText = explainSkat(v0, { ...hand, pickup: !hand.hand })
        .reasons.map((r) => r.text)
        .join(' ')
      const cheap =
        /With the skat .* worth (\d+), too little for your (\d+)\. From .* worth (\d+)/.exec(
          skatText,
        )
      if (cheap) expect(Number(cheap[1]) < v0.bid && v0.bid === Number(cheap[2])).toBe(true)
      const counted = Number(/counts \*\*(\d+)/.exec(skatText)?.[1])
      if (skatText.includes('From eleven on')) expect(counted).toBeGreaterThanOrEqual(11)
      if (skatText.includes('start thinking about a hand game at nine'))
        expect([9, 10]).toContain(counted)
      if (skatText.includes('Nine is the usual mark')) expect(counted).toBeLessThan(9)
      g = apply(g, { type: 'pickup' })
      const v = viewOf(g, toAct(g)!)
      const a = adviseDeclare(v, { finalists: 6, layouts: 0, budget: 0 })
      const best = a.options[0]!
      const { game } = best.contract
      const note = explainDeclare(v, a)
      const x: Naming = { v, a, game, put: best.discard ?? [] }
      claims.check(
        [...note.reasons.map((r) => r.text), ...note.thinking],
        NAMING,
        x,
        `declaring ${seed}`,
      )
      // Other games and other pairs, as a learner would try them.
      for (let k = 0; k < 6; k++) {
        const c = contract(((game + k) % 6) as Game)
        const pair: [Card, Card] = [v.hand[(i + k * 5) % 12]!, v.hand[(i + k * 5 + 3 + k) % 12]!]
        if (pair[0] === pair[1]) continue
        const r = reviewDeclare(v, { contract: c, discard: pair }, a)
        const at = `review ${seed}/${k}`
        claims.check([r.text], REVIEWED, { v, c, best }, at)
        claims.check([r.text], NAMING, { v, a, game: c.game, put: pair }, at)
      }
    }
    expect(claims.problems()).toEqual([])
  })

  it(`during the play, ${DEALS} deals`, { timeout: 3_600_000 }, async () => {
    const ai = new SimpleAi()
    for (let i = 0; i < DEALS; i++) {
      const seed = 50000 + i
      let g = newGame(seed, (i % 3) as Seat)
      while (g.phase !== 'done') {
        const v = viewOf(g, toAct(g)!)
        if (g.phase === 'play') {
          const p = read(v)
          const where = `deal ${seed}, trick ${g.tricks.length + 1}, seat ${v.seat}`
          claims.check(situation(v), PLAY, p, where)
          if (p.legal.length > 1)
            for (const f of consult(p)) {
              conditions(p, f.maxim.id, f.hit.con)
              const texts: string[] = []
              for (const c of f.hit.pro)
                texts.push(f.hit.why(c), ...(f.hit.think?.(c) ?? []), f.hit.head?.(c) ?? '')
              for (const c of f.hit.con) texts.push(f.hit.but?.(c) ?? '')
              claims.check(texts, PLAY, p, `${where}, ${f.maxim.id}`)
              claims.check(sentences(texts), FACTS, p, `${where}, ${f.maxim.id}`)
            }
          // And the whole note, as the table shows it.
          const note = explainPlay(v, { ...(await ai.play(v)), samples: 0 })
          const all = [...note.reasons.map((r) => r.text), ...note.thinking]
          claims.check(all, PLAY, p, `${where}, note`)
          claims.check(sentences(all), FACTS, p, `${where}, note`)
        }
        g = apply(g, await ai.act(v))
      }
    }
    expect(claims.problems()).toEqual([])
  })

  // Nobody at a table plays like this, but the same rules look at these positions, and find other things to say.
  forAll(
    'in any position, however oddly it has come about',
    [played({ auction: 'alone', stop: 'play', jumps: false })],
    ({ game }) => {
      const found = new Claims()
      const v = viewOf(game, toAct(game)!)
      const p = read(v)
      found.check(situation(v), PLAY, p, 'facts')
      for (const { maxim, hit } of p.legal.length > 1 ? consult(p) : []) {
        conditions(p, maxim.id, hit.con)
        const texts = [
          ...hit.pro.flatMap((c) => [hit.why(c), ...(hit.think?.(c) ?? []), hit.head?.(c) ?? '']),
          ...hit.con.map((c) => hit.but?.(c) ?? ''),
        ]
        found.check(texts, PLAY, p, maxim.id)
        found.check(sentences(texts), FACTS, p, maxim.id)
      }
      expect(found.problems()).toEqual([])
    },
    { runs: 200 },
  )
})
