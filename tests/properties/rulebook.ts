/**
 * The rules written down a second time, as plainly as they are explained to a beginner: what may be done at a given
 * moment? The properties ask the engine and this book about every action there is, and both have to agree.
 */
import {
  type Action,
  BIDS,
  type BidAction,
  type BidState,
  type Card,
  type Contract,
  contract,
  DECK,
  forehand,
  type GameState,
  isJack,
  leadOf,
  NULL,
  nullValue,
  type Pair,
  RAMSCH,
  type Seat,
  toAct,
} from '../../src/engine/index.ts'
import { ALL_GAMES, pairsOf, SEATS } from './arbitraries.ts'

export const PASS: BidAction = { type: 'pass' }
const HOLD: BidAction = { type: 'hold' }

/** Every number somebody might come up with, the impossible ones included, and the two other words. */
export const WORDS: readonly BidAction[] = [
  ...[-18, 0, 17.5, Number.NaN, ...Array.from({ length: 270 }, (_, i) => i + 1)].map(
    (value): BidAction => ({ type: 'bid', value }),
  ),
  HOLD,
  PASS,
]

export function maySay(b: BidState, a: BidAction, dealer: Seat): boolean {
  if (b.stage === 'done') return false
  if (a.type === 'pass') return true
  const listening = b.stage !== 'fore-alone' && b.turn === b.listener
  if (a.type === 'hold') return listening
  // Both others have passed without a number: forehand may have the game, for 18 and nothing else.
  if (b.stage === 'fore-alone') return b.turn === forehand(dealer) && a.value === 18
  return !listening && BIDS.includes(a.value) && a.value > b.value
}

export function may(g: GameState, a: Action): boolean {
  const seat = toAct(g)
  const hand = seat === null ? [] : g.hands[seat]
  switch (a.type) {
    case 'bid':
    case 'hold':
    case 'pass': {
      return g.phase === 'bidding' && maySay(g.bidding, a, g.dealer)
    }
    case 'pickup': {
      return g.phase === 'skat' || (g.phase === 'push' && g.skat.length === 2)
    }
    case 'shove': {
      return g.phase === 'push' && g.skat.length === 2
    }
    case 'push': {
      return (
        g.phase === 'push' && g.skat.length === 0 && twoOf(hand, a.cards) && !a.cards.some(isJack)
      )
    }
    case 'declare': {
      return mayDeclare(g, a.contract, a.discard)
    }
    case 'kontra': {
      return mayDouble(g, a.seat)
    }
    case 're': {
      return (
        g.phase === 'play' &&
        g.declarer !== null &&
        g.kontra !== null &&
        !g.kontra.re &&
        g.hands[g.declarer].length === g.kontra.left
      )
    }
    case 'play': {
      if (g.phase !== 'play' || !hand.includes(a.card)) return false
      const class_ = (c: Card): number => leadOf(c, g.contract!.game)
      const led = g.trick[0]
      return (
        led === undefined ||
        class_(a.card) === class_(led) ||
        !hand.some((c) => class_(c) === class_(led))
      )
    }
    case 'concede': {
      return g.phase === 'play' && g.declarer !== null && g.hands[g.declarer].length >= 9
    }
  }
}

const twoOf = (hand: readonly Card[], pair: readonly Card[] | undefined): boolean =>
  pair?.length === 2 && pair[0] !== pair[1] && pair.every((c) => hand.includes(c))

function mayDeclare(g: GameState, raw: Contract, discard?: Pair): boolean {
  // Open cards promise Schwarz, Schwarz promises Schneider, and all of it needs a closed skat.
  const c = contract(raw.game, raw)
  if (c.game === RAMSCH || (c.game === NULL && nullValue(c.hand, c.ouvert) < g.bid)) return false
  if (g.phase === 'skat') return c.hand
  if (g.phase !== 'declare') return false
  const promises =
    c.hand || c.schneiderAnnounced || c.schwarzAnnounced || (c.ouvert && c.game !== NULL)
  return !promises && twoOf(g.hands[g.declarer!], discard)
}

function mayDouble(g: GameState, seat: Seat): boolean {
  if (g.rules.kontra === 'off' || g.phase !== 'play' || g.declarer === null || g.kontra !== null)
    return false
  if (seat === g.declarer || g.hands[seat].length < 10 || g.contract!.ouvert) return false
  return g.rules.kontra === 'anyone' || !refused18(g, seat)
}

/** The first word was a pass, and it was about 18: nobody had said a number yet, or forehand did not hold the first one. */
function refused18(g: GameState, seat: Seat): boolean {
  const first = g.bidding.history.find((e) => e.seat === seat)
  if (first?.kind !== 'pass') return false
  return first.value === 0 || (first.value === 18 && seat === forehand(g.dealer))
}

const FLAGS = Array.from({ length: 16 }, (_, i) => ({
  hand: (i & 1) > 0,
  schneiderAnnounced: (i & 2) > 0,
  schwarzAnnounced: (i & 4) > 0,
  ouvert: (i & 8) > 0,
}))

/** Every action that can be written down, allowed or not. For cards to be put away, some of the pairs have to do. */
export function everything(g: GameState): Action[] {
  const seat = toAct(g)
  const hand = seat === null ? [] : g.hands[seat]
  const elsewhere = DECK.filter((c) => !hand.includes(c))
  const [a, b] = hand
  const odd: Pair[] =
    a === undefined || b === undefined
      ? []
      : [
          [a, a],
          [a, elsewhere[0]!],
          [elsewhere[0]!, elsewhere[1]!],
        ]
  const some: (Pair | undefined)[] = [
    undefined,
    a === undefined || b === undefined ? undefined : [a, b],
    ...odd,
  ]
  return [
    ...WORDS,
    { type: 'pickup' },
    { type: 'shove' },
    { type: 're' },
    { type: 'concede' },
    ...SEATS.map((s): Action => ({ type: 'kontra', seat: s })),
    ...DECK.map((c): Action => ({ type: 'play', card: c })),
    ...[...pairsOf(hand), ...odd].map((cards): Action => ({ type: 'push', cards })),
    ...ALL_GAMES.flatMap((game) =>
      FLAGS.flatMap((flags) =>
        some.map((discard): Action => ({
          type: 'declare',
          contract: { game, ...flags },
          ...(discard ? { discard } : {}),
        })),
      ),
    ),
  ]
}
