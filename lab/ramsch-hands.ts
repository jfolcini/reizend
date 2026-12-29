/**
 * Single hands and decisions around a Ramsch that lesson 8 shows, written to data/lab/ramsch-hands.json.
 *
 *   node lab/ramsch-hands.ts                    everything, about half an hour on one core
 *   node lab/ramsch-hands.ts --part=price,rules  some parts only, the rest of the file stays (passing, price, pairs, rules, fulls, jacks)
 *   node lab/ramsch-hands.ts --scale=0.1        a tenth of the deals
 *
 * Every finished deal is a line in lab/out. An interrupted run goes on where it stopped, and a larger scale only adds deals. The files
 * carry the fingerprint of the player, so that results of an older one are never mixed in.
 *
 * passing  Two hands that would pass, and how often each of them pays in a Ramsch when the two others have passed as well.
 * price    Forehand after two passes: a thin game for 18 against the Ramsch that starts with "weg".
 * pairs    Twelve cards of a forehand in a Schieberamsch and four pairs to hand on, played out on the same deals.
 * rules    Simple rules for handing on, and handing on unseen, against the computer's choice. By seat, by the duds in the hand and
 *          by what takes tricks in it, counted as the coach does.
 * fulls    One more rule on the same deals: aces and tens with no dud beside them first.
 * jacks    A cheap trick in a suit you do not have: is it right to spend a jack on it? By whether a higher one is still out, and
 *          whether a small card is left to get out with.
 */
import { createHash } from 'node:crypto'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'

import { adviseBid, adviseSkat } from '../src/ai/bidding.ts'
import { adviseRamsch, type RamschSettings } from '../src/ai/ramschPlay.ts'
import { advisePush } from '../src/ai/ramschPush.ts'
import { dangerOf } from '../src/coach/push.ts'
import {
  apply,
  type Card,
  DECK,
  type Dealt,
  type GameState,
  type HouseRules,
  isDud,
  isJack,
  knowledge,
  newGame,
  type Pair,
  parseCards,
  pointsOf,
  type RamschResult,
  rankOf,
  rng,
  type Seat,
  shuffled,
  suitOf,
  sumPoints,
  toAct,
  type View,
  viewOf,
} from '../src/engine/index.ts'

const args = new Map(
  process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=') as [string, string]),
)
const ONLY = args.get('part')
const SCALE = Number(args.get('scale') ?? 1)
const SEED = 4_000_000
const PLAIN: HouseRules = { kontra: 'off', ramsch: 'plain' }
const PUSH: HouseRules = { kontra: 'off', ramsch: 'push' }
const settings = (layouts: number): RamschSettings => ({
  layouts,
  budget: 60_000,
  atLeast: layouts,
})
const round = (x: number, digits = 3): number => Math.round(x * 10 ** digits) / 10 ** digits
const SEATS: readonly Seat[] = [0, 1, 2]

/** Hands of twelve that can come up in forehand, and what people would think of handing on. */
export const PUSHING: readonly { cards: string; choices: readonly string[] }[] = [
  {
    cards: 'CJ HJ C9 C7 S10 S8 HA H10 DA DQ D9 D7',
    choices: ['HA H10', 'HA S10', 'HA DA', 'D9 D7'],
  },
  { cards: 'CJ CA CK SA SK S9 S7 H10 HK HQ D8 D7', choices: ['CA H10', 'CA CK', 'CA SA', 'D8 D7'] },
]

const RAW = 'lab/out'
const PLAYER = createHash('sha1')
  .update(
    readdirSync('src/ai')
      .filter((f) => /^(ramsch|layouts)/.test(f))
      .toSorted()
      .map((f) => readFileSync(`src/ai/${f}`, 'utf8'))
      .join(''),
  )
  .digest('hex')
  .slice(0, 8)
/** One line for each of `total` deals. `deal` has to give the same line whenever it is asked for the same number. */
function collect(name: string, total: number, deal: (i: number) => string): string[] {
  const file = `${RAW}/ramsch-${name}-${PLAYER}.txt`
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []
  for (let i = lines.length; i < total; i++) {
    const line = deal(i)
    appendFileSync(file, `${line}\n`)
    lines.push(line)
  }
  return lines.slice(0, total)
}
/** The first seed of deal `i` of a part. More than a thousand tries are never needed. */
const seedAt = (part: number, i: number): number => SEED + part * 10_000_000 + i * 1000

/** The two hands at the top of the page. Both would pass at any table. */
export const PASSING = ['HJ CK CQ S10 SK SQ HK HQ D10 DK', 'CA C9 C8 SA S9 S7 HA H9 H8 D9']

const dealOf = (a: Card[], b: Card[], c: Card[], skat: Card[]): Dealt => ({
  hands: [a, b, c],
  skat: [skat[0]!, skat[1]!],
})

/** Deals the other 22 cards at random round one given hand. */
function around(
  hand: readonly Card[],
  seat: Seat,
  dealer: Seat,
  seed: number,
  house: HouseRules,
): GameState {
  const rest = shuffled(
    DECK.filter((c) => !hand.includes(c)),
    rng(seed),
  )
  const [first, second, third] = SEATS.map((s) => (s === seat ? [...hand] : rest.splice(0, 10)))
  return newGame(seed, dealer, dealOf(first!, second!, third!, rest), house)
}
const wouldPass = (g: GameState, s: Seat): boolean => adviseBid(viewOf(g, s)).limit < 18
const dudsIn = (hand: readonly Card[]): number => hand.filter((c) => pointsOf(c) === 0).length
const mean = (xs: readonly number[]): number =>
  xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
/** Rows by a number, in ascending order. */
function grouped<R>(rows: readonly R[], key: (r: R) => number): [number, R[]][] {
  const groups = new Map<number, R[]>()
  for (const r of rows) groups.set(key(r), [...(groups.get(key(r)) ?? []), r])
  return [...groups].toSorted(([a], [b]) => a - b)
}
const allPass = (g: GameState): GameState => SEATS.reduce((x) => apply(x, { type: 'pass' }), g)

/** Layouts per card. More of them make every single deal better, more deals make the averages better. */
const PLAYED = 40
/** Three sampling players finish a Ramsch. */
function playOut(start: GameState): GameState {
  let g = start
  while (g.phase === 'play')
    g = apply(g, {
      type: 'play',
      card: adviseRamsch(viewOf(g, toAct(g)!), settings(PLAYED)).options[0]!.card,
    })
  return g
}

function passing() {
  return PASSING.map((cards, k) => {
    const hand = parseCards(cards)
    const deals = Math.round(900 * SCALE)
    const rows = collect(`passing${k}`, deals, (i) => {
      const seat = (i % 3) as Seat
      for (let seed = seedAt(1 + k, i); ; seed++) {
        const g = around(hand, seat, 2, seed, PLAIN)
        if (!wouldPass(g, seat)) throw new Error(`${cards} would bid`)
        if (!SEATS.every((s) => wouldPass(g, s))) continue
        const r = playOut(allPass(g)).ramsch!.result!
        return `${Number(r.losers.includes(seat))} ${r.points[seat]}`
      }
    }).map((line) => line.split(' ').map(Number))
    return {
      cards,
      deals,
      pays: round(mean(rows.map((r) => r[0]!))),
      points: round(mean(rows.map((r) => r[1]!)), 1),
    }
  })
}

/** What saying "weg" costs a forehand that could also have played for 18. */
function price() {
  const deals = Math.round(1500 * SCALE)
  const rows = collect('price', deals, (i) => {
    for (let seed = seedAt(5, i); ; seed++) {
      // Seat 0 is in forehand and is asked last.
      const g = newGame(seed, 2, undefined, PLAIN)
      if (!SEATS.every((s) => wouldPass(g, s))) continue
      const alone = apply(apply(apply(g, { type: 'pass' }), { type: 'pass' }), {
        type: 'bid',
        value: 18,
      })
      const game = adviseSkat(viewOf(alone, 0)).pickupExpected
      const ramsch = adviseRamsch(viewOf(allPass(g), 0), settings(200)).options[0]!.score
      return `${dudsIn(g.hands[0])} ${round(game, 2)} ${round(ramsch, 2)}`
    }
  }).map((line) => {
    const [duds, game, ramsch] = line.split(' ').map(Number)
    return { duds: duds!, game: game!, ramsch: ramsch! }
  })
  const better = rows.filter((r) => r.game > r.ramsch)
  return {
    deals,
    /** Share of these forehands that do better with a game than with the Ramsch, and by how much. */
    gameIsBetter: round(better.length / deals),
    gain: round(mean(better.map((r) => r.game - r.ramsch)), 1),
    byDuds: grouped(rows, (r) => Math.max(1, Math.min(6, r.duds))).map(([duds, x]) => ({
      duds,
      n: x.length,
      gameIsBetter: round(mean(x.map((r) => Number(r.game > r.ramsch)))),
    })),
    byRamsch: grouped(rows, (r) => Math.max(-40, Math.min(20, Math.round(r.ramsch / 10) * 10))).map(
      ([around10, x]) => ({
        about: around10,
        n: x.length,
        ramsch: round(mean(x.map((r) => r.ramsch)), 1),
        game: round(mean(x.map((r) => r.game)), 1),
      }),
    ),
  }
}

/** Everybody hands on what the computer player likes best, except for one seat, which does as it is told. */
type Hand = (twelve: readonly Card[], g: GameState) => Pair | null
const computer: Hand = (_, g) => advisePush(viewOf(g, toAct(g)!), settings(40)).options[0]!.cards
function handRound(start: GameState, who: Seat, what: Hand): GameState {
  let g = start
  while (g.phase === 'push') {
    const seat = toAct(g)!
    // Everybody looks at the skat first, except for the one who is told not to.
    if (g.hands[seat].length === 10)
      g = apply(g, { type: seat === who && what === unseen ? 'shove' : 'pickup' })
    else g = apply(g, { type: 'push', cards: (seat === who ? what : computer)(g.hands[seat], g)! })
  }
  return g
}
const unseen: Hand = () => null
const plain = (hand: readonly Card[]): Card[] => hand.filter((c) => !isJack(c))
/** The most expensive cards first; among equals the higher one. */
const dear = (cards: readonly Card[]): Card[] =>
  [...cards].toSorted((a, b) => pointsOf(b) - pointsOf(a) || rankOf(b) - rankOf(a))
const RULES: Record<string, Hand> = {
  computer,
  /** The two most expensive cards. */
  expensive: (hand) => pairOf(dear(plain(hand))),
  /** The most expensive cards that have no dud beside them; if there are fewer than two, the next most expensive. */
  uncovered: (hand) => {
    const cards = plain(hand)
    const covered = (c: Card): boolean =>
      cards.some((x) => suitOf(x) === suitOf(c) && x < c && isDud(x))
    return pairOf([...dear(cards.filter((c) => !covered(c))), ...dear(cards.filter(covered))])
  },
  /** Empties the shortest suit, and takes the most expensive card of the next one if there is only one card in it. */
  short: (hand) => {
    const suits = [0, 1, 2, 3]
      .map((s) => dear(plain(hand).filter((c) => suitOf(c) === s)))
      .filter((x) => x.length > 0)
      .toSorted((a, b) => a.length - b.length || pointsOf(b[0]!) - pointsOf(a[0]!))
    return pairOf(suits[0]!.length > 1 ? suits[0]! : [suits[0]![0]!, suits[1]![0]!])
  },
  unseen,
}
const pairOf = (cards: readonly Card[]): Pair => [cards[0]!, cards[1]!]

const relative = (r: RamschResult, seat: Seat): number =>
  (3 * r.scores[seat] - r.scores[0] - r.scores[1] - r.scores[2]) / 2

interface Tried {
  seat: Seat
  duds: number
  danger: number
  /** For every rule: do I pay, all ten tricks for me, for anybody, and points on the sheet above the average of the others. */
  results: { pays: number; march: number; anybody: number; sheet: number }[]
}
function rules() {
  const deals = Math.round(900 * SCALE)
  const names = Object.keys(RULES)
  const rows = SEATS.flatMap((seat) =>
    collect(`rules${seat}`, deals, (i) => {
      for (let seed = seedAt(10 + seat, i); ; seed++) {
        const g = newGame(seed, 2, undefined, PUSH)
        if (!SEATS.every((s) => wouldPass(g, s))) continue
        const results = names.map((rule) => {
          const r = playOut(handRound(allPass(g), seat, RULES[rule]!)).ramsch!.result!
          return [
            Number(r.losers.includes(seat)),
            Number(r.march === seat),
            Number(r.march !== null),
            relative(r, seat),
          ].join(',')
        })
        return [dudsIn(g.hands[seat]), dangerOf(g.hands[seat]).count, ...results].join(' ')
      }
    }).map((line): Tried => {
      const [duds, danger, ...results] = line.split(' ')
      return {
        seat,
        duds: Number(duds),
        danger: Number(danger),
        results: results.map((x) => {
          const [pays, march, anybody, sheet] = x.split(',').map(Number)
          return { pays: pays!, march: march!, anybody: anybody!, sheet: sheet! }
        }),
      }
    }),
  )
  const of = (some: readonly Tried[], rule: string) =>
    some.map((r) => r.results[names.indexOf(rule)]!)
  const result = (some: readonly Tried[], rule: string) => ({
    pays: round(mean(of(some, rule).map((r) => r.pays))),
    sheet: round(mean(of(some, rule).map((r) => r.sheet)), 1),
  })
  const kinds = (name: string, key: (r: Tried) => number) =>
    grouped(rows, key).map(([kind, x]) => ({
      [name]: kind,
      n: x.length,
      computer: result(x, 'computer'),
      unseen: result(x, 'unseen'),
      /** How far looking is ahead of not looking, on the same deals, with its standard error. */
      ...ahead(of(x, 'computer').map((r, i) => r.sheet - of(x, 'unseen')[i]!.sheet)),
    }))
  return {
    deals,
    /** All ten tricks for one player, in deals in which everybody hands on what the computer likes best. */
    marches: { deals: rows.length, n: of(rows, 'computer').filter((r) => r.anybody).length },
    /** Seat 0 is in forehand. `sheet`: own score minus the average of the others. */
    bySeat: SEATS.flatMap((seat) =>
      names.map((rule) => {
        const some = rows.filter((r) => r.seat === seat)
        return {
          seat,
          rule,
          ...result(some, rule),
          march: round(mean(of(some, rule).map((r) => r.march))),
        }
      }),
    ),
    byDuds: kinds('duds', (r) => Math.max(1, Math.min(6, r.duds))),
    /** Jacks, and suits with an ace or a ten and no dud; four and more together. */
    byDanger: kinds('danger', (r) => Math.min(4, r.danger)),
  }
}
const ahead = (differences: readonly number[]) => {
  const m = mean(differences)
  const variance = mean(differences.map((d) => (d - m) ** 2))
  return { lookIsAhead: round(m, 1), se: round(Math.sqrt(variance / differences.length), 1) }
}

/** Aces and tens with no dud beside them, then the other aces and tens, then whatever is most expensive. */
const fullsFirst: Hand = (hand) => {
  const cards = plain(hand)
  const full = (c: Card): boolean => pointsOf(c) >= 10
  const covered = (c: Card): boolean =>
    cards.some((x) => suitOf(x) === suitOf(c) && x < c && isDud(x))
  return pairOf([
    ...dear(cards.filter((c) => full(c) && !covered(c))),
    ...dear(cards.filter((c) => full(c) && covered(c))),
    ...dear(cards.filter((c) => !full(c))),
  ])
}
/** One more rule on the deals of `rules`, by seat. */
function fulls() {
  const deals = Math.round(900 * SCALE)
  return SEATS.map((seat) => {
    const rows = collect(`fulls${seat}`, deals, (i) => {
      for (let seed = seedAt(10 + seat, i); ; seed++) {
        const g = newGame(seed, 2, undefined, PUSH)
        if (!SEATS.every((s) => wouldPass(g, s))) continue
        const r = playOut(handRound(allPass(g), seat, fullsFirst)).ramsch!.result!
        return `${Number(r.losers.includes(seat))} ${relative(r, seat)}`
      }
    }).map((line) => line.split(' ').map(Number))
    return {
      seat,
      deals,
      pays: round(mean(rows.map((r) => r[0]!))),
      sheet: round(mean(rows.map((r) => r[1]!)), 1),
    }
  })
}

function pairs() {
  const deals = Math.round(300 * SCALE)
  return PUSHING.map(({ cards, choices }, k) => {
    const twelve = parseCards(cards)
    const options = choices.map((pair) => pairOf(parseCards(pair)))
    const rows = collect(`pairs${k}`, deals, (i) => {
      for (let seed = seedAt(6 + k, i); ; seed++) {
        const rest = shuffled(
          DECK.filter((c) => !twelve.includes(c)),
          rng(seed),
        )
        const hands = dealOf(
          twelve.slice(0, 10),
          rest.slice(0, 10),
          rest.slice(10),
          twelve.slice(10),
        )
        const g = newGame(seed, 2, hands, PUSH)
        if (!wouldPass(g, 1) || !wouldPass(g, 2)) continue
        return options
          .map((pair) => {
            const r = playOut(handRound(allPass(g), 0, () => pair)).ramsch!.result!
            return `${Number(r.losers.includes(0))},${relative(r, 0)}`
          })
          .join(' ')
      }
    }).map((line) => line.split(' ').map((x) => x.split(',').map(Number)))
    return {
      cards,
      deals,
      choices: choices.map((pair, i) => ({
        pair,
        pays: round(mean(rows.map((r) => r[i]![0]!))),
        sheet: round(mean(rows.map((r) => r[i]![1]!)), 1),
      })),
    }
  })
}

/** You cannot follow suit, and there is hardly anything in the trick: take it with a jack to be rid of it, or keep the jack? */
function jacks() {
  const deals = Math.round(1200 * SCALE)
  const seen = collect('spare-jacks', deals, (i) => {
    let seed = seedAt(20, i)
    let g = newGame(seed, 2, undefined, PLAIN)
    while (!SEATS.every((s) => wouldPass(g, s))) g = newGame(++seed, 2, undefined, PLAIN)
    g = allPass(g)
    const found: string[] = []
    while (g.phase === 'play') {
      const v = viewOf(g, toAct(g)!)
      const { options } = adviseRamsch(v, settings(isFreeForJack(v) ? 100 : PLAYED))
      if (isFreeForJack(v)) {
        const best = (jack: boolean): number =>
          Math.max(...options.filter((o) => isJack(o.card) === jack).map((o) => o.score))
        const hidden = knowledge(v).unseen
        const higher = hidden.some((c) => isJack(c) && c > Math.max(...v.hand.filter(isJack)))
        const facts = [!higher, hasWayOut(v.hand, hidden), sumPoints(v.trick)].map(Number)
        found.push([...facts, round(best(true) - best(false), 1)].join())
      }
      g = apply(g, { type: 'play', card: options[0]!.card })
    }
    return found.join(' ') || '-'
  })
    .filter((line) => line !== '-')
    .flatMap((line) => line.split(' '))
    .map((x) => x.split(',').map(Number))
  return [1, 0].flatMap((top) =>
    [1, 0].map((wayOut) => {
      const some = seen.filter((x) => x[0] === top && x[1] === wayOut).map((x) => x[3]!)
      const { lookIsAhead: gain, se } = ahead(some)
      return {
        /** Is it the highest jack that is still out? */
        top: top === 1,
        /** Is there a small card in the hand that gives the lead away afterwards? */
        wayOut: wayOut === 1,
        n: some.length,
        /** What spending the jack is worth on the sheet, against the best other card. */
        gain,
        se,
        better: round(mean(some.map((x) => Number(x > 0)))),
      }
    }),
  )
}
/** A card that is lower than everything of its suit that is still out. */
const hasWayOut = (hand: readonly Card[], hidden: readonly Card[]): boolean =>
  hand.some((c) => {
    const out = hidden.filter((x) => !isJack(x) && suitOf(x) === suitOf(c))
    return !isJack(c) && out.length > 0 && out.every((x) => x > c)
  })
/** Off suit, four points or less on the table and no jack among them, and both a jack and something else in the hand. */
const isFreeForJack = (v: View): boolean =>
  v.trick.length > 0 &&
  !v.trick.some(isJack) &&
  !v.hand.some((c) => !isJack(c) && suitOf(c) === suitOf(v.trick[0]!)) &&
  sumPoints(v.trick) <= 4 &&
  v.hand.some(isJack) &&
  v.hand.some((c) => !isJack(c))

const PARTS = { passing, price, pairs, rules, fulls, jacks }
type Part = keyof typeof PARTS
const FILE = 'data/lab/ramsch-hands.json'
const about = {
  method:
    'Random deals round the given hands; the other players hold hands that would pass. Played by three sampling players who see only their own cards ' +
    '(src/ai/ramschPlay.ts). All choices of one kind are tried on the same deals.',
  seed: SEED,
  caveat: 'Computer players, not people. Trust differences more than levels.',
}
interface Saved {
  /** `parts`: when each part was measured, and with which player (the start of a hash over its files). */
  about?: { parts?: Record<string, { date: string; player: string }> }
}
// Each part is written as soon as it is done, and the others stay as they are.
for (const folder of ['data/lab', RAW]) mkdirSync(folder, { recursive: true })
for (const part of (ONLY ? ONLY.split(',') : Object.keys(PARTS)) as Part[]) {
  const before = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Saved) : {}
  const made = { date: new Date().toISOString().slice(0, 10), player: PLAYER }
  const parts = { ...before.about?.parts, [part]: made }
  const next = { ...before, about: { ...about, parts }, [part]: PARTS[part]() }
  writeFileSync(FILE, `${JSON.stringify(next, null, 2)}\n`)
  console.error(`${part} done`)
}
