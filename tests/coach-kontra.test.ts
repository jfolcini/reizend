/** Kontra and Re: the coach says what the lab found, and every sentence fits the cards. */
import { afterAll, describe, expect, it } from 'vitest'

import lab from '../data/lab/kontra.json' with { type: 'json' }
import { KONTRA_CLUB, kontraSteps } from '../src/ai/kontra.ts'
import { finish } from '../src/ai/play.ts'
import { SimpleAi } from '../src/ai/simple.ts'
import type { KontraAdvice } from '../src/ai/types.ts'
import { type CoachNote, explainKontra, reviewKontra, situation } from '../src/coach/index.ts'
import { leastValue } from '../src/coach/kontra.ts'
import { DECLARER_WON } from '../src/coach/kontraOdds.ts'
import { saying } from '../src/content/sayings.ts'
import {
  apply,
  contract,
  deal,
  type GameState,
  GRAND,
  gameValue,
  HEARTS,
  isTrump,
  leadOf,
  NULL,
  newGame,
  nullHoles,
  parseCards,
  type Seat,
  toAct,
  type View,
  viewOf,
  whyNotKontra,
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

const NAMES = ['Anna', 'Jupp', 'Renate'] as const
const SEATS: readonly Seat[] = [0, 1, 2]
const rate = (rows: readonly { hand: string; declarerWins: number }[], hand: string): number =>
  Math.round(100 * rows.find((r) => r.hand === hand)!.declarerWins)

describe('what the coach has learned from the lab', () => {
  const { suit, grand, ours, about } = lab
  const trumps = (label: string): number => rate(suit.byTrumps, label)
  const even = 100 * about.even

  it('is quoted with the right numbers', () => {
    // One number for two and three trumps, as in the lessons: they are the same within the error.
    expect(DECLARER_WON.twoOrThree).toBe(trumps('2 trumps'))
    expect(Math.abs(trumps('2 trumps') - trumps('3 trumps'))).toBeLessThanOrEqual(1)
    expect(DECLARER_WON.four.emptySuit).toBe(
      rate(suit.fourTrumpsAndMore, '4 trumps and an empty side suit'),
    )
    expect(DECLARER_WON.four.noEmptySuit).toBe(
      rate(suit.fourTrumpsAndMore, '4 trumps, no empty side suit'),
    )
    expect(DECLARER_WON.fiveOrMore).toBe(trumps('5 or more trumps'))
    expect(DECLARER_WON.twoJacks).toEqual(
      grand.twoJacksByAces.map((r) => Math.round(100 * r.declarerWins)),
    )
    expect(DECLARER_WON.doubled).toEqual({
      suit: rate(ours.suit, 'says Kontra'),
      grand: rate(ours.grand, 'says Kontra'),
      null: rate(ours.null, 'says Kontra'),
    })
  })

  it('puts four trumps close to the line, and five, or four with an empty suit, clearly below it', () => {
    expect(even - trumps('4 trumps')).toBeLessThan(7)
    expect(even - DECLARER_WON.four.emptySuit).toBeGreaterThan(10)
    expect(even - trumps('5 or more trumps')).toBeGreaterThan(30)
    for (const few of ['1 trump', '2 trumps', '3 trumps']) expect(trumps(few)).toBeGreaterThan(even)
    // "One trump is better news than two or three."
    expect(trumps('1 trump')).toBeLessThan(trumps('2 trumps'))
    // In a Grand two jacks are the line, and one is nothing.
    const [none, one, two] = grand.byJacks.map((r) => 100 * r.declarerWins)
    expect(Math.min(none!, one!)).toBeGreaterThan(even + 15)
    expect(Math.abs(two! - even)).toBeLessThan(3)
  })

  it('leaves no argument in sure tricks and aces', () => {
    const [oneSure, twoSure] = suit.fourTrumpsBySureTricks.map((r) => r.declarerWins)
    expect(twoSure!).toBeGreaterThanOrEqual(oneSure!)
    const aces = suit.byAces.slice(0, 3).map((r) => r.declarerWins)
    expect(Math.max(...aces) - Math.min(...aces)).toBeLessThan(0.04)
  })
})

// ---------------------------------------------------------------------------------------------------------

/** An auction and a game named by the simple players. */
async function started(seed: number, ai: SimpleAi): Promise<GameState | null> {
  const dealer = (seed % 3) as Seat
  let g = newGame(seed, dealer, deal(seed, dealer), { kontra: 'anyone', ramsch: 'off' })
  while (g.phase !== 'play' && g.phase !== 'done') g = apply(g, await ai.act(viewOf(g, toAct(g)!)))
  return g.phase === 'done' ? null : g
}

interface Said {
  v: View
  a: KontraAdvice
}
const gameOf = (x: Said) => x.v.contract!.game
const own = (x: Said): number => x.v.hand.filter((c) => isTrump(c, gameOf(x))).length
const holds = (x: Said, text: string): boolean => cardsIn(text).every((c) => x.v.hand.includes(c))
const without = (x: Said, suits: string): boolean =>
  suits.split(' and no ').every((s) => !x.v.hand.some((c) => leadOf(c, gameOf(x)) === suitNamed(s)))
const isGrand = (x: Said): boolean => gameOf(x) === GRAND
const CLAIMS: Claim<Said>[] = [
  [/^You hold (\w+) trumps?\b/, (m, x) => amount(m[1]!) === own(x) && !isGrand(x)],
  [/^You hold (?:only )?(\w+) jacks?\b/, (m, x) => amount(m[1]!) === own(x) && isGrand(x)],
  [/^One trump is better news/, (_, x) => own(x) === 1],
  [/^Four trumps/, (_, x) => own(x) === 4 && !isGrand(x)],
  [/^Four trumps and no (.+): (?:that|as a rule)/, (m, x) => without(x, m[1]!)],
  // All four suits and trumps are in the hand: nothing is empty.
  [
    /With an empty suit beside them they would be/,
    (_, x) => new Set(x.v.hand.map((c) => leadOf(c, gameOf(x)))).size === 4,
  ],
  [
    /^You hold (\w+) trumps, and that is a \*Kontra\*/,
    (m, x) => amount(m[1]!) >= 5 && x.a.declarerWins < x.a.even,
  ],
  [/only the jacks are trumps, and you have (\w+)/, (m, x) => (m[1] === 'none' ? 0 : 1) === own(x)],
  [/^Two jacks are the line/, (_, x) => own(x) === 2 && isGrand(x)],
  [
    /low cards catch it\. You hold (.+)\.$/,
    (m, x) => holds(x, m[1]!) && cardsIn(m[1]!).every((c) => c % 8 < 2),
  ],
  [/you hold no seven and no eight/, (_, x) => x.v.hand.every((c) => c % 8 > 1)],
  [
    /^(.+) (?:is|are) strong, but the declarer knew/,
    (m, x) => holds(x, m[1]!) && own(x) < 4 && !x.a.say,
  ],
  // A bid of 33 in hearts needs "with or without three". The cards named are the three on top, and they cover it.
  [
    /that only with or without (\w+)\. You hold (.+), so either your partner has (.+), or 61 points/,
    (m, x) => {
      const top = [...cardsIn(m[2]!), ...cardsIn(m[3]!)]
      return (
        holds(x, m[2]!) &&
        !cardsIn(m[3]!).some((c) => x.v.hand.includes(c)) &&
        top.length === amount(m[1]!) &&
        gameValue(top, x.v.contract!).value >= x.v.bid
      )
    },
  ],
  [/about (\d+)%/, (m, x) => Number(m[1]) === Math.round(100 * x.a.declarerWins)],
  [
    /It pays, but only just|is close, both are fine/,
    (_, x) => !x.a.say && x.a.declarerWins < x.a.even,
  ],
  [/left the skat alone/, (_, x) => x.v.contract!.hand],
  // What the game is worth cannot be more than it turns out to be, and a Null has a fixed value.
  [
    /^If you are wrong, \w+ gets (at least )?(\d+) instead of (\d+)\.$/,
    (m, x) =>
      Number(m[2]) === 2 * Number(m[3]) &&
      Number(m[3]) >= x.v.bid &&
      !m[1] === (gameOf(x) === NULL),
  ],
  [
    /^If you are wrong, the game costs you (\d+) instead of (\d+)\.$/,
    (m, x) => {
      const { value } = gameValue([...x.v.hand, ...(x.v.skat ?? [])], x.v.contract!)
      return Number(m[2]) === 4 * value && Number(m[1]) === 8 * value
    },
  ],
  [/nobody expects that/, (_, x) => own(x) >= (isGrand(x) ? 3 : 4)],
  [/that is close to the line/, (_, x) => own(x) === (isGrand(x) ? 2 : 4)],
  // The declarer.
  [
    /^Your weak spots? (?:is|are) (.+)\. Whoever/,
    (m, x) =>
      cardsIn(m[1]!).length === nullHoles(x.v.hand, x.v.skat ?? []).length && holds(x, m[1]!),
  ],
  [
    /most of the other (\w+) in one hand/,
    (m, x) => amount(m[1]!) <= (isGrand(x) ? 4 : 11) - own(x) && amount(m[1]!) > 1,
  ],
  [
    /^Outside you have (.+) to win tricks with/,
    (m, x) => holds(x, m[1]!) && cardsIn(m[1]!).every((c) => !isTrump(c, gameOf(x))),
  ],
  [
    /^You have no ace outside/,
    (_, x) => x.v.hand.every((c) => c % 8 !== 6 || isTrump(c, gameOf(x))),
  ],
  // Never what the lab has refuted, and never a count of nothing.
  [/sure (?:trump )?trick|[Cc]ounted over|\b0 (?:layouts|ways)/, () => false],
]

describe('Kontra and Re in words', () => {
  const claims = new Claims()
  afterAll(() => {
    if (process.env['COACH_CLAIMS']) console.log(claims.report())
  })
  const linesOf = (n: CoachNote): string[] => [
    n.headline,
    ...n.reasons.map((r) => r.text),
    ...n.thinking,
  ]
  const check = (x: Said, where: string): void => {
    const note = explainKontra(x.v, x.a, NAMES)
    const lines = linesOf(note)
    // Whole reasons and single sentences: some claims need the one, some the other.
    claims.check(
      [...lines, ...sentences(lines).filter((s) => !lines.includes(s))],
      CLAIMS,
      x,
      where,
    )
    if (note.saying) expect(saying(note.saying), note.saying).toBeDefined()
    for (const said of [true, false]) {
      const r = reviewKontra(x.v, said, x.a, NAMES)
      for (const line of [...lines, r.text]) expect(untidy(line, 420), line).toBeNull()
      // Whoever does what the advice says is right.
      if (said === x.a.say) expect(r.verdict).toBe('best')
    }
  }

  it('say nothing that is not so', { timeout: 120_000 }, async () => {
    const ai = new SimpleAi()
    let notes = 0
    for (let seed = 0; seed < 120; seed++) {
      const g = await started(seed, ai)
      if (!g) continue
      for (const s of SEATS) {
        const v = viewOf(g, s)
        if (whyNotKontra(v) !== null) continue
        const a = finish(kontraSteps(v, KONTRA_CLUB))
        // Whatever a defender can work out about the value is not above the real one, unless the game is overbid.
        const real = gameValue([...g.hands[g.declarer!], ...g.skat], g.contract!).value
        if (real >= g.bid) expect(leastValue(v, g.contract!)).toBeLessThanOrEqual(real)
        // A defender deals out no layouts, so the note must not speak of any.
        expect(a.samples).toBe(0)
        check({ v, a }, `${seed}/${s} Kontra`)
        const re = viewOf(apply(g, { type: 'kontra', seat: s }), g.declarer!)
        for (const declarerWins of [0.45, 0.72, 0.9])
          check(
            { v: re, a: { ...a, declarerWins, say: declarerWins > 0.75, samples: 40 } },
            `${seed} Re`,
          )
        notes += 4
      }
    }
    expect(notes).toBeGreaterThan(300)
    expect(claims.problems()).toEqual([])
  })

  /** A defender in hearts with these cards. */
  const at = (hand: string): View => {
    const g = newGame(3, 0)
    const v = viewOf(g, 1)
    return {
      ...v,
      hand: parseCards(hand),
      phase: 'play',
      declarer: 2,
      contract: contract(HEARTS),
      bid: 18,
    }
  }
  const chance = (declarerWins: number, say = declarerWins < 0.55): KontraAdvice => ({
    say,
    declarerWins,
    even: 2 / 3,
    samples: 0,
  })

  it('call four trumps close, and four with an empty suit a Kontra', () => {
    const empty = 'CJ H10 HQ H8 CA CK C9 SA S9 S8'
    const note = explainKontra(at(empty), chance(0.6), NAMES)
    expect(note.headline).toBe('*Kontra* is close, both are fine')
    expect(note.reasons[0]!.text).toBe(
      'Four trumps and no diamonds: that is a *Kontra*. There you trump early, and your partner can lead it again. The declarer wins 52 of 100 such games.',
    )
    // Without anything else in the hand the rule has an exception, and the note says why.
    const weak = explainKontra(at('H10 HQ H9 H8 CK CQ C9 SK S9 S8'), chance(0.71), NAMES)
    expect(weak.headline).toBe('Do not say *Kontra*')
    expect(weak.reasons[0]!.text).toContain(
      'as a rule that is a *Kontra*. But your trumps are low and you have no ace outside.',
    )
    const full = explainKontra(at('CJ H10 HQ H8 CA CK C9 SA S9 D8'), chance(0.7), NAMES)
    expect(full.reasons[0]!.text).toContain('Four trumps are close to the line.')
  })

  it('do not let anybody double because of aces', () => {
    const v = at('CJ H8 CA CK C9 SA S9 D8 D9 DK')
    const note = explainKontra(v, chance(0.84), NAMES)
    expect(note.reasons[0]!.text).toContain(
      'You hold two trumps, and that is the split every declarer hopes for.',
    )
    expect(note.reasons.map((r) => r.text).join(' ')).toContain(
      '♣J, ♣A and ♠A are strong, but the declarer knew that they were missing',
    )
    expect(reviewKontra(v, true, chance(0.84), NAMES)).toMatchObject({ verdict: 'slip' })
    expect(reviewKontra(v, false, chance(0.84), NAMES)).toMatchObject({ verdict: 'best' })
  })

  it('have a word about silence only if the chance was clearly good', () => {
    const v = at('CJ H10 HQ H8 H7 CK C9 SA S9 D8')
    expect(reviewKontra(v, false, chance(0.4), NAMES)).toMatchObject({ verdict: 'slip' })
    expect(reviewKontra(v, false, chance(0.55, true), NAMES)).toMatchObject({ verdict: 'best' })
    expect(reviewKontra(v, true, chance(0.6), NAMES)).toMatchObject({ verdict: 'good' })
  })
})

describe('after the word', () => {
  it('everybody at the table has it in the list of facts, and nobody before', async () => {
    const ai = new SimpleAi()
    const facts = (g: GameState, s: Seat): string => situation(viewOf(g, s), NAMES).join(' ')
    let seen = 0
    for (let seed = 0; seed < 60 && seen < 12; seed++) {
      const g = await started(seed, ai)
      const by = g ? SEATS.find((s) => whyNotKontra(viewOf(g, s)) === null) : undefined
      if (!g || by === undefined) continue
      seen++
      const partner = SEATS.find((s) => s !== by && s !== g.declarer)!
      for (const s of SEATS) expect(facts(g, s)).not.toMatch(/Kontra/)
      // Nobody has played yet. Only one of the three is told to lead.
      const order = [0, 1, 2].map((i) => ((g.leader + i) % 3) as Seat)
      expect(facts(g, order[0]!)).toContain('You lead')
      expect(facts(g, order[1]!)).toContain('leads, you play second.')
      expect(facts(g, order[2]!)).toContain('leads, you play last.')
      const doubled = apply(g, { type: 'kontra', seat: by })
      const { game } = g.contract!
      const what = game === GRAND ? 'jacks and aces' : game === NULL ? 'low cards' : 'many trumps'
      expect(facts(doubled, by)).toContain('You have said *Kontra*')
      expect(facts(doubled, partner)).toContain(
        `Your partner has said *Kontra*, so expect ${what} there.`,
      )
      expect(facts(doubled, g.declarer!)).toContain(
        `${NAMES[by]} has said *Kontra*, so expect ${what} there.`,
      )
      const again = apply(doubled, { type: 're' })
      for (const s of SEATS) expect(facts(again, s)).toContain('the game counts four times')
    }
    expect(seen).toBe(12)
  })
})
