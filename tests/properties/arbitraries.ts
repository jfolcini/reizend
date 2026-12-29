/**
 * What the properties are tried on: cards, contracts, house rules, and deals as far as they have been played.
 *
 * Everything that happens in a deal grows out of two things: a shuffled deck, which shrinks towards the sorted one, and
 * a list of numbers, each of which picks one of the things that may be done at that moment. 0 is always the plainest of
 * them. So whatever goes wrong shrinks to a short story with simple cards, and it is always a story the rules allow.
 */
import * as fc from 'fast-check'

import { simplePush } from '../../src/ai/ramsch.ts'
import { bidAction, pushAction, simpleBid, simpleDeclare, simplePlay } from '../../src/ai/simple.ts'
import {
  type Action,
  announcements,
  apply,
  BIDS,
  type Card,
  type Contract,
  canConcede,
  cardCode,
  cardsCode,
  contract,
  DECK,
  type Dealt,
  type Game,
  type GameState,
  GRAND,
  type HouseRules,
  legalActions,
  legalBidActions,
  NULL,
  newGame,
  nullValue,
  type Pair,
  RAMSCH,
  type Seat,
  SUIT_GAMES,
  toAct,
  trumpOrder,
  viewOf,
} from '../../src/engine/index.ts'
import { shown } from './property.ts'

// -- small things -------------------------------------------------------------------------------------------

export const SEATS: readonly Seat[] = [0, 1, 2]
export const TRUMP_GAMES: readonly Game[] = [...SUIT_GAMES, GRAND]
/** Everything a declarer can play. */
export const DECLARED: readonly Game[] = [...TRUMP_GAMES, NULL]
export const ALL_GAMES: readonly Game[] = [...DECLARED, RAMSCH]

export const seats = (): fc.Arbitrary<Seat> => fc.constantFrom(...SEATS)
export const card = (): fc.Arbitrary<Card> => fc.constantFrom(...DECK)
export const anyGame = (all: readonly Game[] = ALL_GAMES): fc.Arbitrary<Game> =>
  fc.constantFrom(...all)
/** A seed for the generator of the engine. */
export const seeds = (): fc.Arbitrary<number> => fc.nat({ max: 0xffffffff })

/** Different cards in any order. */
export const cards = (min = 0, max = DECK.length): fc.Arbitrary<Card[]> =>
  fc
    .shuffledSubarray([...DECK], { minLength: min, maxLength: max })
    .map((cs) => shown(cs, () => `<${cardsCode(cs)}>`))

/** Four jacks and a suit from the top: ten cards that take every trick, whoever leads. */
const DREAMS: readonly (readonly Card[])[] = SUIT_GAMES.map((suit) => trumpOrder(suit).slice(0, 10))
const dream = fc.oneof(
  { withCrossShrink: true },
  { arbitrary: fc.constant(null), weight: 24 },
  { arbitrary: fc.tuple(fc.constantFrom(...DREAMS), fc.nat({ max: 2 })), weight: 1 },
)

/**
 * The whole deck. A number of zeros is the sorted one; every other number exchanges two cards. Now and then one of the
 * three gets the hand of their dreams, or nobody would ever make a Schwarz they have announced.
 */
export const decks = (): fc.Arbitrary<Card[]> =>
  fc.tuple(dream, ...DECK.slice(1).map((at) => fc.nat({ max: at }))).map(([wish, ...steps]) => {
    const deck = [...DECK]
    const exchange = (a: number, b: number): void => {
      ;[deck[a], deck[b]] = [deck[b]!, deck[a]!]
    }
    steps.forEach((back, i) => {
      exchange(i + 1, i + 1 - back)
    })
    if (wish) {
      const [hand, seat] = wish
      hand.forEach((c, i) => {
        exchange(10 * seat + i, deck.indexOf(c))
      })
    }
    return deck
  })

const wordsOf = (d: Dealt): string =>
  `${d.hands.map((h, s) => `${s}: ${cardsCode(h)}`).join(' | ')} | skat: ${cardsCode(d.skat)}`

const deals = (): fc.Arbitrary<Dealt> =>
  decks().map((d) =>
    shown(
      { hands: [d.slice(0, 10), d.slice(10, 20), d.slice(20, 30)], skat: [d[30]!, d[31]!] },
      wordsOf,
    ),
  )

/** Every contract that can be written down, as `contract` completes it. */
export const contracts = (all: readonly Game[] = DECLARED): fc.Arbitrary<Contract> =>
  fc
    .record(
      {
        game: anyGame(all),
        hand: fc.boolean(),
        schneiderAnnounced: fc.boolean(),
        schwarzAnnounced: fc.boolean(),
        ouvert: fc.boolean(),
      },
      { noNullPrototype: true },
    )
    .map(({ game, hand, ouvert, ...said }) =>
      contract(game, game === NULL ? { hand, ouvert } : { hand, ouvert, ...said }),
    )

export const houseRules = (): fc.Arbitrary<HouseRules> =>
  fc.record(
    {
      kontra: fc.constantFrom<HouseRules['kontra']>('off', 'bidders', 'anyone'),
      ramsch: fc.constantFrom<HouseRules['ramsch']>('off', 'plain', 'push'),
    },
    { noNullPrototype: true },
  )

// -- deals in progress --------------------------------------------------------------------------------------

/** A deal as far as it has been played: `states[i]` is the position after `i` actions, `game` the last of them. */
export interface Played {
  log: readonly Action[]
  states: readonly GameState[]
  game: GameState
}

export interface Course {
  rules?: fc.Arbitrary<HouseRules>
  /** How the auction ends: somebody plays alone, everybody passes, or either. */
  auction?: 'any' | 'alone' | 'passed'
  /** What the declarer may name, as far as the bid allows it. */
  games?: readonly Game[]
  /** Now and then somebody says a number far above the next one. Good for the rules, too wild for a coach. */
  jumps?: boolean
  /**
   * Everybody bids and plays by rule of thumb, with a slip now and then, instead of at random. Declarers win such games,
   * and the positions look like those at a real table. 0 is then what the rule-of-thumb player would do.
   */
  sense?: boolean
  /** Where the story stops: anywhere, while a card is to be played, or at the end of the deal. */
  stop?: 'anywhere' | 'play' | 'end'
}

/** More than any deal needs, exchanging cards before a Ramsch included. */
const LONGEST = 60

export function played({
  rules = houseRules(),
  auction = 'any',
  games = DECLARED,
  jumps = true,
  sense = false,
  stop = 'anywhere',
}: Course = {}): fc.Arbitrary<Played> {
  const numbers = (minLength: number): fc.Arbitrary<number[]> =>
    fc.array(fc.nat({ max: 9999 }), { minLength, maxLength: LONGEST, size: 'max' })
  // One number for every action. A complete deal needs most of them, and 0 for all that are missing.
  const choices =
    stop === 'end'
      ? fc.oneof({ withCrossShrink: true }, numbers(0), { arbitrary: numbers(LONGEST), weight: 4 })
      : numbers(0)
  return fc
    .tuple(deals(), seats(), rules, choices)
    .map(([dealt, dealer, house, all]) => {
      const log: Action[] = []
      const states = [newGame(1, dealer, dealt, house)]
      const now = (): GameState => states.at(-1)!
      const go = (n: number): void => {
        const a = decide(now(), n, { auction, games, jumps, sense })
        log.push(a)
        states.push(apply(now(), a))
      }
      for (const n of all) if (now().phase !== 'done') go(n)
      if (stop === 'end') while (now().phase !== 'done') go(0)
      if (stop === 'play') {
        while (now().phase !== 'play' && now().phase !== 'done') go(0)
        // Too far: back to one of the moments at which a card was to be played.
        const plays = states.flatMap((g, i) => (g.phase === 'play' ? [i] : []))
        if (now().phase === 'done' && plays.length > 0)
          states.length = plays[all.length % plays.length]! + 1
      }
      return told(log.slice(0, states.length - 1), states)
    })
    .filter((p) => stop !== 'play' || p.game.phase === 'play')
}

const told = (log: readonly Action[], states: readonly GameState[]): Played =>
  shown({ log, states, game: states.at(-1)! }, tell)

type Manner = Required<Pick<Course, 'auction' | 'games' | 'jumps' | 'sense'>>

/** Turns a number into something that may be done now. 0 stands for the plainest thing: pass, pick up, the first card. */
export function decide(g: GameState, n: number, o: Manner): Action {
  const pick = <T>(all: readonly T[], k = n): T => all[k % all.length]!
  const words = announcements(g)
  if (words.length > 0 && n % (o.sense ? 12 : 5) === 4) return pick(words)
  if (canConcede(g) && n % 50 === 42) return { type: 'concede' }
  if (o.sense) {
    const a = sensible(g, n, o)
    if (a) return a
  }
  switch (g.phase) {
    case 'bidding': {
      const [say, pass] = legalBidActions(g.bidding) as [Action, Action | undefined]
      if (!pass || o.auction === 'passed') return { type: 'pass' }
      if (g.bidding.stage === 'fore-alone') return o.auction === 'alone' ? say : pick([pass, say])
      const higher = say.type === 'bid' && o.jumps ? BIDS.filter((b) => b > say.value) : []
      if (higher.length > 0 && n % 8 === 7) return { type: 'bid', value: pick(higher, n >> 3) }
      return pick([pass, say, say])
    }
    case 'skat': {
      return pick([{ type: 'pickup' }, { type: 'pickup' }, ...handGames(g, o.games)])
    }
    case 'declare': {
      const all = openTo(g, o.games, false)
      const pairs = pairsOf(g.hands[g.declarer!])
      return {
        type: 'declare',
        contract: pick(all),
        discard: pick(pairs, Math.floor(n / all.length)),
      }
    }
    default: {
      return pick(legalActions(g))
    }
  }
}

/** What a beginner would do who knows the rules of thumb, or in one case out of four the second or third idea. */
function sensible(g: GameState, n: number, o: Manner): Action | null {
  const v = viewOf(g, toAct(g)!)
  const idea = <T>(all: readonly T[]): T | undefined =>
    all[Math.min([0, 0, 0, 1, 0, 0, 2, 0][n % 8]!, all.length - 1)]
  switch (g.phase) {
    case 'bidding': {
      if (o.auction === 'passed' || n % 8 === 3) return null
      const a = bidAction(v, simpleBid(v).limit)
      return g.bidding.stage === 'fore-alone' && o.auction === 'alone'
        ? { type: 'bid', value: 18 }
        : a
    }
    case 'skat': {
      return n % 8 === 3 ? null : { type: 'pickup' }
    }
    case 'declare': {
      const best = idea(simpleDeclare(v).filter((x) => o.games.includes(x.contract.game)))
      return best?.discard
        ? { type: 'declare', contract: best.contract, discard: best.discard }
        : null
    }
    case 'push': {
      return n % 8 === 3 ? null : pushAction(simplePush(v))
    }
    default: {
      const best = idea(simplePlay(v).options)
      return best ? { type: 'play', card: best.card } : null
    }
  }
}

const handGames = (g: GameState, games: readonly Game[]): Action[] =>
  openTo(g, games, true).map((c) => ({ type: 'declare', contract: c }))

/** Contracts that the bid leaves open, with every announcement. If none of the wanted games is among them, all of them. */
function openTo(g: GameState, games: readonly Game[], hand: boolean): Contract[] {
  const said = [{}, { schneiderAnnounced: true }, { schwarzAnnounced: true }, { ouvert: true }]
  const all = DECLARED.flatMap((game) =>
    game === NULL
      ? [false, true]
          .filter((o) => nullValue(hand, o) >= g.bid)
          .map((ouvert) => contract(NULL, { hand, ouvert }))
      : (hand ? said : [{}]).map((extra) => contract(game, { hand, ...extra })),
  )
  const wanted = all.filter((c) => games.includes(c.game))
  return wanted.length > 0 ? wanted : all
}

export const pairsOf = (hand: readonly Card[]): Pair[] =>
  hand.flatMap((a, i) => hand.slice(i + 1).map((b): Pair => [a, b]))

// -- in words -----------------------------------------------------------------------------------------------

/** The log in the format of the annotated games (src/content/walkthrough.ts), so that a failure can be pasted there. */
export function written(log: readonly Action[]): string {
  const parts: string[] = []
  let line: string[] = []
  const flush = (): void => {
    if (line.length > 0) parts.push(line.join(' '))
    line = []
  }
  for (const a of log) {
    if (a.type === 'play') {
      line.push(cardCode(a.card))
      continue
    }
    flush()
    if (a.type === 'bid') parts.push(`bid ${a.value}`)
    else if (a.type === 'declare') parts.push(declared(a.contract, a.discard))
    else if (a.type === 'push') parts.push(`push ${cardsCode(a.cards)}`)
    else if (a.type === 'kontra') parts.push(`kontra ${['you', 'left', 'right'][a.seat]}`)
    else parts.push(a.type)
  }
  flush()
  return parts.join('; ')
}

function declared(c: Contract, discard?: Pair): string {
  const flags = [
    c.hand && 'hand',
    c.schneiderAnnounced && 'schneider',
    c.schwarzAnnounced && 'schwarz',
    c.ouvert && 'ouvert',
  ].filter(Boolean)
  return ['declare', 'DHSCGNR'[c.game], ...(discard ?? []).map(cardCode), ...flags].join(' ')
}

const tell = ({ states, log }: Played): string => {
  const { dealt, dealer, rules } = states[0]!
  return `{ dealer ${dealer}, Kontra ${rules.kontra}, Ramsch ${rules.ramsch} | ${wordsOf(dealt)} | ${written(log) || 'nothing yet'} }`
}

// -- two deals that look the same ---------------------------------------------------------------------------

/** Two deals that `seat` cannot tell apart: some of the cards this player has never seen have changed places. */
export interface Lookalikes {
  seat: Seat
  real: Played
  other: Played
}

/**
 * Exchanges the names of two hidden cards in the whole story, from the deal to the last trick. What comes out is a deal
 * that could just as well have happened, unless somebody breaks the rules in it: then the exchange is left out. Any other
 * place for the hidden cards can be reached in this way.
 */
export const lookalikes = (deal: fc.Arbitrary<Played>, seat = seats()): fc.Arbitrary<Lookalikes> =>
  fc
    .tuple(
      deal,
      seat,
      fc.array(fc.tuple(fc.nat({ max: 31 }), fc.nat({ max: 31 })), { minLength: 1, maxLength: 9 }),
    )
    .map(([real, me, exchanges]) => {
      const unseen = DECK.filter((c) => !seenBy(real, me).has(c))
      let other = real
      const done: string[] = []
      if (unseen.length > 0)
        for (const [i, j] of exchanges) {
          const a = unseen[i % unseen.length]!
          const b = unseen[j % unseen.length]!
          const next = a === b ? null : renamed(other, a, b)
          if (!next) continue
          other = next
          done.push(`${cardCode(a)} and ${cardCode(b)}`)
        }
      return shown(
        { seat: me, real, other },
        () => `for seat ${me}, with ${done.join(', then ') || 'nothing'} exchanged: ${tell(real)}`,
      )
    })

/** Every card this player has had before their eyes at some moment of the deal. */
function seenBy({ states }: Played, seat: Seat): Set<Card> {
  const seen = new Set<Card>()
  for (const g of states) {
    const v = viewOf(g, seat)
    const table = [...v.trick, ...v.tricks.flatMap((t) => t.cards)]
    for (const c of [...v.hand, ...table, ...(v.open ?? []), ...(v.skat ?? [])]) seen.add(c)
  }
  return seen
}

function renamed({ states, log }: Played, a: Card, b: Card): Played | null {
  const name = (c: Card): Card => (c === a ? b : c === b ? a : c)
  const both = ([x, y]: Pair): Pair => [name(x), name(y)]
  const { seed, dealer, dealt, rules } = states[0]!
  const hands = dealt.hands.map((h) => h.map(name)) as Dealt['hands']
  const story: Action[] = log.map((x) => {
    if (x.type === 'play') return { ...x, card: name(x.card) }
    if (x.type === 'push') return { ...x, cards: both(x.cards) }
    return x.type === 'declare' && x.discard ? { ...x, discard: both(x.discard) } : x
  })
  const out = [newGame(seed, dealer, { hands, skat: both(dealt.skat) }, rules)]
  try {
    for (const x of story) out.push(apply(out.at(-1)!, x))
  } catch {
    return null
  }
  return told(story, out)
}

// -- documents from outside ---------------------------------------------------------------------------------

/** Things that have no business where they are found. */
const junk = (): fc.Arbitrary<unknown> =>
  fc.oneof(
    fc.constantFrom<unknown>(
      null,
      undefined,
      true,
      0,
      -1,
      1.5,
      1e300,
      '',
      'x',
      [],
      {},
      [null],
      '__proto__',
    ),
    fc.jsonValue({ maxDepth: 2 }),
  )

/** A document in which something has gone wrong: parts of it are missing, or something else is in their place. */
export const damaged = <T>(sound: fc.Arbitrary<T>): fc.Arbitrary<unknown> =>
  fc
    .tuple(
      sound,
      fc.array(fc.tuple(fc.array(fc.nat({ max: 99 }), { maxLength: 6 }), fc.option(junk())), {
        minLength: 1,
        maxLength: 4,
      }),
    )
    .map(([x, hits]) => {
      const box = { x: structuredClone(x) as unknown }
      for (const [path, instead] of hits) hit(box, ['x', ...path], instead)
      return box.x
    })

function hit(
  root: Record<string, unknown>,
  path: readonly (string | number)[],
  instead: unknown,
): void {
  let at: Record<string, unknown> = root
  let key = 'x'
  for (const step of path.slice(1)) {
    const inside = at[key]
    if (!inside || typeof inside !== 'object') break
    const keys = Object.keys(inside)
    if (keys.length === 0) break
    at = inside as Record<string, unknown>
    key = keys[Number(step) % keys.length]!
  }
  if (instead !== null) at[key] = instead
  // A list closes up when something is taken out of it. Lists with holes do not come out of any store.
  else if (Array.isArray(at)) at.splice(Number(key), 1)
  else delete at[key]
}

// -- helpers -----------------------------------------------------------------------------------------------

/** Freezes a value to the last corner. Whoever tries to change it gets an error. */
export function frozen<T>(x: T): T {
  if (typeof x === 'object' && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x)
    for (const v of Object.values(x)) frozen(v)
  }
  return x
}

/** What a function throws, or null. */
export function complaint(f: () => unknown): string | null {
  try {
    f()
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}
