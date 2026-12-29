import { describe, expect, it, vi } from 'vitest'

import { convention } from '../src/ai/conventions.ts'
import { DirectAi, openValues, slip } from '../src/ai/direct.ts'
import { bidRange, dealLayouts, drawLayouts, plausibility, runLength } from '../src/ai/layouts.ts'
import { advisePlay, EVERY_TRICK, forecast, MASTER, pointsNeeded } from '../src/ai/play.ts'
import { SimpleAi } from '../src/ai/simple.ts'
import {
  apply,
  type Card,
  cardCode,
  contract,
  DECK,
  type Game,
  type GameState,
  GRAND,
  isJack,
  isTrump,
  isVoid,
  knowledge,
  leadOf,
  legalActions,
  legalCards,
  matadors,
  NULL,
  newGame,
  parseCards,
  popcount,
  rng,
  type Seat,
  shuffled,
  toAct,
  toMask,
  type View,
  viewOf,
} from '../src/engine/index.ts'

const H = parseCards
const QUICK = { ...MASTER, layouts: 40, deals: 2000, budget: 1e9 }

/**
 * A game in progress. Forehand is seat 1 (seat 0 deals). `plays` are the cards on the table so far, in order; the rest of the
 * hands is filled up at random, which is all the player under test can know anyway.
 */
function table(o: {
  hand: string
  seat: Seat
  declarer: Seat
  game: Game
  plays?: string
  bid?: number
  seed?: number
}): View {
  const plays = H(o.plays ?? '')
  const mine = H(o.hand)
  for (let seed = o.seed ?? 1; ; seed++) {
    const rest = shuffled(
      DECK.filter((c) => !mine.includes(c) && !plays.includes(c)),
      rng(seed),
    )
    const hands: [Card[], Card[], Card[]] = [[], [], []]
    hands[o.seat] = [...mine]
    plays.forEach((c, i) => {
      if ((1 + i) % 3 !== o.seat) hands[((1 + i) % 3) as Seat].push(c)
    })
    for (const s of [0, 1, 2] as Seat[])
      while (hands[s].length < 10)
        hands[s].push(rest.pop() ?? DECK.find((c) => !hands.flat().includes(c))!)
    const all = new Set(hands.flat())
    const skat = DECK.filter((c) => !all.has(c)) as [Card, Card]
    let g = newGame(0, 0, { hands, skat })
    // The declarer gets the game for the first number.
    while (g.phase === 'bidding') {
      const s = toAct(g)!
      g = apply(
        g,
        s !== o.declarer
          ? { type: 'pass' }
          : g.bidding.turn === g.bidding.listener && g.bidding.stage !== 'fore-alone'
            ? { type: 'hold' }
            : { type: 'bid', value: o.bid ?? 18 },
      )
    }
    g = apply(g, { type: 'pickup' })
    g = apply(g, { type: 'declare', contract: contract(o.game), discard: skat })
    try {
      for (const c of plays) g = apply(g, { type: 'play', card: c })
    } catch {
      continue // These random hands would have had to follow suit.
    }
    expect(toAct(g)).toBe(o.seat)
    return viewOf(g, o.seat)
  }
}
const choice = (v: View): string => cardCode(advisePlay(v, QUICK).options[0]!.card)

describe('layouts', () => {
  it('lists every layout when there are few and respects what is known', async () => {
    const simple = new SimpleAi()
    let complete = 0
    for (let i = 0; i < 40; i++) {
      let g: GameState = newGame(900 + i, (i % 3) as Seat)
      while (g.phase !== 'done') {
        const seat = toAct(g)!
        const v = viewOf(g, seat)
        if (g.phase === 'play') {
          const k = knowledge(v)
          const l = dealLayouts(v, k, 60, rng(i))
          expect(l.count).toBeGreaterThan(0)
          const seen = new Set<string>()
          for (let n = 0; n < l.count; n++) {
            const all = [l.hands[0][n]!, l.hands[1][n]!, l.hands[2][n]!, l.skat[n]!]
            // No card twice, everybody holds the right number, nobody holds a suit they have shown out of.
            expect(popcount(all[0]! | all[1]! | all[2]! | all[3]!)).toBe(
              all.reduce((sum, m) => sum + popcount(m), 0),
            )
            expect(popcount(all[3]!)).toBe(2)
            for (const s of [0, 1, 2] as Seat[]) {
              expect(popcount(all[s]!)).toBe(g.hands[s].length)
              if (s !== seat)
                for (const c of DECK)
                  if ((all[s]! >>> c) & 1)
                    expect(isVoid(k, s, leadOf(c, k.game)), cardCode(c)).toBe(false)
            }
            seen.add(all.join())
          }
          if (l.complete) {
            complete++
            expect(seen.size).toBe(l.count)
            // The truth has to be among them.
            const truth = [...g.hands.map(toMask), toMask(g.skat)].join()
            if (seat !== g.declarer || g.pickedUp) expect(seen.has(truth)).toBe(true)
          }
        }
        g = apply(g, await simple.act(v))
      }
    }
    expect(complete).toBeGreaterThan(50)
  })

  it('thinks like a card player about the skat and the declarer', () => {
    const v = table({ hand: 'C9 CQ SA S10 S8 H10 HK D8 D9 DQ', seat: 1, declarer: 0, game: 3 })
    const k = knowledge(v)
    const l = dealLayouts(v, k, 4000, rng(5))
    const trumpsWith = (): number => {
      let sum = 0
      let weight = 0
      for (let i = 0; i < l.count; i++) {
        const n = DECK.filter((c) => (l.hands[0][i]! >>> c) & 1 && isTrump(c, 3)).length
        sum += l.weight[i]! * n
        weight += l.weight[i]!
      }
      return sum / weight
    }
    const before = trumpsWith()
    plausibility(v, k, l)
    // Nine trumps are out. Dealt blindly he would hold about four of them, but he chose this suit.
    expect(before).toBeLessThan(4.4)
    expect(trumpsWith()).toBeGreaterThan(5)
    let jackInSkat = 0
    const drawn = drawLayouts(l, 200, rng(6))
    for (const { index, share } of drawn)
      if (DECK.some((c) => isJack(c) && (l.skat[index]! >>> c) & 1)) jackInSkat += share
    expect(jackInSkat).toBeLessThan(0.02)
    expect(drawn.reduce((sum, d) => sum + d.share, 0)).toBeCloseTo(1)
  })

  it('reads the auction: how far somebody went and what they refused', () => {
    let g = newGame(1, 0) // seat 1 listens, seat 2 calls
    g = apply(g, { type: 'bid', value: 18 })
    g = apply(g, { type: 'hold' })
    g = apply(g, { type: 'bid', value: 20 })
    g = apply(g, { type: 'pass' })
    g = apply(g, { type: 'pass' }) // the dealer does not say 22
    expect(bidRange(g.bidding, 1)).toEqual({ low: 18, high: 20 })
    expect(bidRange(g.bidding, 0)).toEqual({ low: 0, high: 22 })
    expect(bidRange(g.bidding, 2)).toEqual({ low: 20, high: Number.POSITIVE_INFINITY })
  })

  it('counts matadors like the engine', () => {
    const random = rng(3)
    for (let i = 0; i < 500; i++) {
      const cards = shuffled(DECK, random).slice(0, 12)
      for (const game of [0, 1, 2, 3, 4] as Game[])
        expect(runLength(toMask(cards), game)).toBe(matadors(cards, game).count)
    }
  })
})

describe('goals', () => {
  it('knows how many points the declarer needs', () => {
    const with1 = toMask(H('CJ HJ CA C10 CK C9 HA H7 S8 D8 D9 DQ'))
    expect(pointsNeeded(contract(3), 24, with1)).toBe(61)
    // Overbid by one step: Schneider would save it. By two: every trick. By more: nothing helps.
    expect(pointsNeeded(contract(3), 33, with1)).toBe(90)
    expect(pointsNeeded(contract(3), 48, with1)).toBe(EVERY_TRICK)
    expect(pointsNeeded(contract(3), 60, with1)).toBe(61)
    expect(pointsNeeded(contract(3, { schneiderAnnounced: true }), 18, with1)).toBe(90)
    expect(pointsNeeded(contract(3, { schwarzAnnounced: true }), 18, with1)).toBe(EVERY_TRICK)
  })
})

describe('card play', () => {
  it('puts a full on a trick the partner has already won', () => {
    // Clubs. Seat 2 leads nothing special, declarer (0) has followed low, partner (1) holds the trick with the ace.
    const v = table({
      hand: 'C7 HA H10 HQ S9 S8 D10 DK D9 D8',
      seat: 0,
      declarer: 2,
      game: 3,
      plays: 'SA S7',
    })
    // Seat 1 led the ace of spades, the declarer in seat 2 followed: it is ours. Spades have to be followed.
    expect(choice(v)).toMatch(/^S/)
    const w = table({
      hand: 'C7 HA H10 HQ H9 H8 D10 DK D9 D8',
      seat: 0,
      declarer: 2,
      game: 3,
      plays: 'SA S7',
    })
    expect(['HA', 'H10', 'D10']).toContain(choice(w))
  })

  it('gives nothing away on a trick the declarer has won', () => {
    const v = table({
      hand: 'HA H10 HK HQ H9 H8 D10 DK D9 D8',
      seat: 0,
      declarer: 2,
      game: 3,
      plays: 'S7 SA',
    })
    expect(['H8', 'H9', 'D8', 'D9']).toContain(choice(v))
    // With a trump in hand the same trick is worth taking.
    const w = table({
      hand: 'C9 HA HK HQ H9 H8 D10 DK D9 D8',
      seat: 0,
      declarer: 2,
      game: 3,
      plays: 'S7 SA',
    })
    expect(choice(w)).toBe('C9')
  })

  it('does not trump a trick the partner owns', () => {
    const v = table({
      hand: 'CJ C9 C8 HQ H9 H8 D7 DK D9 D8',
      seat: 0,
      declarer: 2,
      game: 3,
      plays: 'SA S7',
    })
    expect(choice(v)).toMatch(/^[HD]/)
  })

  it('leads an ace against a Grand', () => {
    const v = table({
      hand: 'HA H10 HK H8 SQ S9 D9 D8 C9 C8',
      seat: 1,
      declarer: 2,
      game: GRAND,
      bid: 48,
    })
    expect(choice(v)).toBe('HA')
  })

  it('does not lead trump into the declarer', () => {
    for (const declarer of [0, 2] as Seat[]) {
      const v = table({ hand: 'C9 C8 CQ HQ HK H9 S8 S9 SK D8', seat: 1, declarer, game: 3 })
      expect(choice(v)).not.toMatch(/^C/)
    }
  })

  it('leads short to the friend and long to the foe, all else equal', () => {
    const hand = 'H9 S9 S8 S7 SQ D8 D9 C9 C8 CQ'
    const lead = (declarer: Seat, card: string): number => {
      const v = table({ hand, seat: 1, declarer, game: 3 })
      return convention(v, knowledge(v), H(card)[0]!)
    }
    expect(lead(2, 'S8')).toBeGreaterThan(lead(2, 'H9')) // declarer next: long
    expect(lead(0, 'H9')).toBeGreaterThan(lead(0, 'S8')) // partner next: short
  })

  it('attacks a Null with a singleton and ducks as declarer with the highest safe card', () => {
    const v = table({ hand: 'H8 SA SK SQ S10 CA CK CQ C10 CJ', seat: 1, declarer: 2, game: NULL })
    expect(choice(v)).toBe('H8')
    const d = table({
      hand: 'H7 H9 HJ S7 S8 S9 C7 C8 D7 D8',
      seat: 2,
      declarer: 2,
      game: NULL,
      plays: 'HQ',
    })
    expect(choice(d)).toBe('HJ')
  })

  it('answers a forced card at once and with a win chance', () => {
    const v = table({
      hand: 'S9 HA H10 HQ H9 H8 D10 DK D9 D8',
      seat: 0,
      declarer: 2,
      game: 3,
      plays: 'S7 SA',
    })
    const t = performance.now()
    const advice = advisePlay(v, MASTER)
    expect(performance.now() - t).toBeLessThan(1500)
    expect(advice.options).toHaveLength(1)
    expect(advice.options[0]!.win).toBeGreaterThanOrEqual(0)
    expect(advice.options[0]!.win).toBeLessThanOrEqual(1)
  })

  it('is reproducible and lists every legal card once', () => {
    const v = table({ hand: 'CJ C9 SA S10 HK HQ D7 D8 D9 H8', seat: 1, declarer: 0, game: 3 })
    const a = advisePlay(v, QUICK)
    expect(advisePlay(v, QUICK)).toEqual(a)
    expect(a.options.map((o) => o.card).toSorted((x, y) => x - y)).toEqual(
      [...v.hand].toSorted((x, y) => x - y),
    )
    expect(a.samples).toBeGreaterThan(25)
    for (let i = 1; i < a.options.length; i++)
      expect(a.options[i - 1]!.score).toBeGreaterThanOrEqual(a.options[i]!.score)
  })

  it('never sees more points than there are, however the shares of the layouts add up', () => {
    // Ten trumps take every trick, whatever the others hold. The average was 120.00000000000001 once.
    const v = table({ hand: 'CJ SJ HJ DJ DA D10 DK DQ D9 D8', seat: 1, declarer: 1, game: 0 })
    for (const o of advisePlay(v, QUICK).options) {
      expect(o.points).toBeLessThanOrEqual(120)
      expect(o.points).toBeCloseTo(120)
    }
  })

  it('gives the same answer on a slow machine if it has the time', () => {
    const views = [
      table({ hand: 'CJ C9 SA S10 HK HQ D7 D8 D9 H8', seat: 1, declarer: 0, game: 3 }),
      // Only one card may be played.
      table({
        hand: 'S9 HA H10 HQ H9 H8 D10 DK D9 D8',
        seat: 0,
        declarer: 2,
        game: 3,
        plays: 'S7 SA',
      }),
    ]
    const answers = views.map((v) => advisePlay(v, QUICK))
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => {
      now += 60_000
      return now
    })
    try {
      expect(views.map((v) => advisePlay(v, QUICK))).toEqual(answers)
    } finally {
      clock.mockRestore()
    }
  })

  it('slips like a human: never a full on a lost trick, never something much worse', () => {
    const v = table({
      hand: 'HA H10 HK HQ H9 H8 D10 DK D9 D8',
      seat: 0,
      declarer: 2,
      game: 3,
      plays: 'S7 SA',
    })
    const advice = advisePlay(v, QUICK)
    const c = slip(v, advice)
    expect(['HA', 'H10', 'D10']).not.toContain(cardCode(c))
    const picked = advice.options.find((o) => o.card === c)!
    expect(picked.win).toBeGreaterThan(advice.options[0]!.win - 0.16)
  })
})

describe('forecast', () => {
  it('leaves the order alone and is kinder to the declarer early in a game the defenders judge', () => {
    for (const game of [2, GRAND])
      for (const declarerThinks of [true, false])
        for (const tricks of [0, 4, 9]) {
          const f = [0, 0.2, 0.5, 0.8, 1].map((x) => forecast(x, 60, game, declarerThinks, tricks))
          for (let i = 1; i < f.length; i++) expect(f[i]!).toBeGreaterThan(f[i - 1]!)
          for (const x of f) expect(x > 0 && x < 1).toBe(true)
        }
    expect(forecast(0.5, 60, 2, true, 0)).toBeCloseTo(0.5)
    expect(forecast(0.5, 60, 2, false, 0)).toBeGreaterThan(0.7)
    expect(forecast(0.5, 60, 2, false, 9)).toBeLessThan(0.6)
    expect(forecast(0.5, 60, NULL, false, 0)).toBe(0.5)
  })

  it('comes with every card', () => {
    const v = table({ hand: 'H9 S9 S8 S7 SQ D8 D9 C9 C8 CQ', seat: 1, declarer: 0, game: 3 })
    for (const o of advisePlay(v, { ...QUICK, layouts: 10 }).options) {
      expect(o.chance).toBeGreaterThanOrEqual(0)
      expect(o.chance).toBeLessThanOrEqual(o.win + 0.06) // a defender's forecast is more modest than the count
    }
  })
})

describe('whole deals', () => {
  it('plays legally at every strength, from the first bid to the last card', async () => {
    const ai = new DirectAi()
    for (const [strength, deals] of [
      ['beginner', 30],
      ['club', 5],
      ['master', 1],
    ] as const)
      for (let i = 0; i < deals; i++) {
        let g = newGame(7000 + i, (i % 3) as Seat)
        while (g.phase !== 'done') {
          const v = viewOf(g, toAct(g)!)
          const a = await ai.act(v, strength)
          if (a.type === 'play')
            expect(legalCards(v.hand, v.trick, v.contract!.game)).toContain(a.card)
          g = apply(g, a)
        }
        expect(g.phase).toBe('done')
      }
  })

  it('gives exact open-card values for the review', async () => {
    const simple = new SimpleAi()
    let g = newGame(31, 1)
    while (g.phase !== 'play') g = apply(g, await simple.act(viewOf(g, toAct(g)!)))
    // Follow the best card for the side to move to the end: the promised value must come true.
    const best = (s: GameState): { card: Card; declarerPoints: number } => {
      const values = openValues(s)
      expect(values).toHaveLength(legalActions(s).length)
      const mine = toAct(s) === s.declarer
      return values.reduce((a, b) => (b.declarerPoints > a.declarerPoints === mine ? b : a))
    }
    const promised = best(g).declarerPoints
    while (g.phase === 'play') {
      expect(best(g).declarerPoints).toBe(promised)
      g = apply(g, { type: 'play', card: best(g).card })
    }
    if (g.contract!.game !== NULL) expect(g.result!.declarerPoints).toBe(promised)
    expect(openValues(g)).toEqual([])
  })
})
