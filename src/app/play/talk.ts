/**
 * When a regular may say something, and what. Sayings are picked by the cue in content/sayings.ts, and only
 * where they are true: nobody mentions a short suit that is not short, and nobody gives away a card or a count
 * that the learner could not know.
 */
import { type Cue, type Saying, sayingsFor } from '../../content/sayings.ts'
import {
  type Action,
  type Card,
  CLUBS,
  type Contract,
  DIAMONDS,
  type Game,
  type GameState,
  GRAND,
  isFull,
  isJack,
  isTrump,
  leadOf,
  NULL,
  nextSeat,
  pointsBySide,
  R10,
  RA,
  RK,
  rankOf,
  type Seat,
  type Settlement,
  SPADES,
  SUITS,
  suitOf,
  sumPoints,
  TRUMP,
  type Trick,
} from '../../engine/index.ts'
import { PEOPLE, type Regular } from './people.ts'

export interface Occasion {
  cue: Cue
  /** Who could say it; the more likely speaker first. */
  by: Regular[]
  /** How well it fits, 0..1. */
  chance: number
  /** Only these sayings of the cue are true here. */
  only?: string[]
}

const GAME_CUE: readonly Cue[] = [
  'game-diamonds',
  'game-hearts',
  'game-spades',
  'game-clubs',
  'game-grand',
  'game-null',
]
const regulars = (...seats: (Seat | null)[]): Regular[] =>
  seats.filter((s): s is Regular => s === 1 || s === 2)

/** A rule finds an occasion in what has just happened, or none. Without anybody to say it, it is none. */
const occasion = (cue: Cue, by: Regular[], chance: number, only?: string[]): Occasion[] =>
  by.length > 0 ? [only ? { cue, by, chance, only } : { cue, by, chance }] : []
const EVERYBODY: readonly Seat[] = [0, 1, 2]

/** Occasions that a single action creates, best first. */
export function occasions(before: GameState, seat: Seat, a: Action, after: GameState): Occasion[] {
  const others = regulars(1, 2).filter((s) => s !== seat)
  switch (a.type) {
    case 'kontra':
    case 're': {
      return occasion(a.type, [...regulars(seat), ...others], 0.5)
    }
    case 'pass': {
      return onPass(before, seat, after)
    }
    case 'pickup': {
      if (before.ramsch) return []
      return occasion('take-skat', seat === 0 ? others : regulars(seat), 0.14, [
        seat === 0 ? 'nicht-auf-den-skat' : 'goldene-ohren',
      ])
    }
    case 'declare': {
      return onDeclare(a.contract, seat, others)
    }
    case 'play': {
      return before.ramsch ? inRamsch(before, after) : onCard(before, seat, a.card, after)
    }
    default: {
      return []
    }
  }
}

function onPass(before: GameState, seat: Seat, after: GameState): Occasion[] {
  const { history } = before.bidding
  const said = new Set(
    history.filter((e) => e.kind !== 'pass' && e.seat !== seat).map((e) => e.seat),
  )
  const silent = !history.some((e) => e.seat === seat && e.kind !== 'pass')
  return [
    ...(after.ramsch ? occasion('ramsch', regulars(1, 2), 0.5) : []),
    ...(said.size === 2 ? occasion('others-bid', regulars(seat), 0.5) : []),
    // Nothing about the hand itself: that would be help for the partner.
    ...(silent ? occasion('pass', regulars(seat), 0.12, ['fahrradklingel']) : []),
  ]
}

function onDeclare(c: Contract, seat: Seat, others: Regular[]): Occasion[] {
  const declarer = regulars(seat)
  return [
    ...(c.ouvert ? occasion('game-open', others, 0.6) : []),
    ...(c.hand ? occasion('hand-game', [...declarer, ...others], 0.4) : []),
    ...onGame(c, declarer, others),
    ...(c.hand ? [] : occasion('discard', declarer, 0.12)),
  ]
}

/** Every game has sayings of its own. */
function onGame(c: Contract, declarer: Regular[], others: Regular[]): Occasion[] {
  const cue = GAME_CUE[c.game]
  if (!cue) return []
  switch (c.game) {
    case NULL: {
      return c.ouvert ? [] : occasion(cue, others, 0.3, ['null-ist-gut'])
    }
    case GRAND: {
      return occasion(cue, others, 0.35)
    }
    case DIAMONDS: {
      return occasion(cue, others, 0.22)
    }
    case SPADES: {
      return occasion(cue, declarer, 0.25)
    }
    default: {
      return occasion(cue, [...declarer, ...others], 0.2)
    }
  }
}

/** Everybody for himself: whoever picks up the points gets no sympathy. */
function inRamsch(before: GameState, after: GameState): Occasion[] {
  const t = after.tricks.at(before.tricks.length)
  if (!t) return []
  const mockers = regulars(1, 2).filter((s) => s !== t.winner)
  return [
    ...(t.points >= 21 ? occasion('ramsch-trick', mockers, 0.45) : []),
    ...(before.tricks.length >= 8 && t.points >= 15
      ? occasion('late-big-trick', mockers, 0.5)
      : []),
  ]
}

/** A card, and what one has to know about it to have something to say. */
interface Played {
  before: GameState
  after: GameState
  seat: Seat
  card: Card
  game: Game
  declarer: Seat
  defenders: Seat[]
  /** Tricks that lay face down before. */
  number: number
  trump: boolean
  /** The trick that this card has completed. */
  done: Trick | null
}

/** Best first. */
const CARD_RULES: readonly ((p: Played) => Occasion[])[] = [
  oldMan,
  drawTrump,
  sideAce,
  firstLead,
  fullsGone,
  secondHand,
  lateTrick,
  smear,
  kingFalls,
  bigTrick,
  sureWin,
]

function onCard(before: GameState, seat: Seat, card: Card, after: GameState): Occasion[] {
  const { contract, declarer } = before
  if (!contract || declarer === null || contract.game === NULL) return []
  const { game } = contract
  const number = before.tricks.length
  const played: Played = {
    before,
    after,
    seat,
    card,
    game,
    declarer,
    defenders: EVERYBODY.filter((s) => s !== declarer),
    number,
    trump: isTrump(card, game),
    done: after.tricks.at(number) ?? null,
  }
  return CARD_RULES.flatMap((rule) => rule(played))
}

const leads = (p: Played): boolean => p.before.trick.length === 0

/** The jack of clubs. */
function oldMan({ card, seat }: Played): Occasion[] {
  return isJack(card) && suitOf(card) === CLUBS
    ? occasion('old-man', [...regulars(seat), ...regulars(1, 2)], 0.12)
    : []
}

function drawTrump(p: Played): Occasion[] {
  if (!leads(p) || p.seat !== p.declarer || !p.trump || p.number > 3 || p.game >= GRAND) return []
  const only = isJack(p.card) ? undefined : ['trumpf-seele']
  return occasion('draw-trump', [...regulars(p.seat), ...regulars(...p.defenders)], 0.12, only)
}

/** The declarer cashes an ace while there are still trumps against him. */
function sideAce(p: Played): Occasion[] {
  if (!leads(p) || p.seat !== p.declarer || p.trump || p.number > 3 || p.game >= GRAND) return []
  if (rankOf(p.card) !== RA || !p.before.pickedUp) return []
  // Only as far as the learner can tell: as declarer by counting, once they have seen the skat, and as defender by their own
  // trumps. A word about those of their partner would give them away.
  const inSight: readonly Seat[] = p.declarer === 0 ? p.defenders : [0]
  const against = inSight.some((s) => p.before.hands[s].some((x) => isTrump(x, p.game)))
  return against ? occasion('side-ace', regulars(...p.defenders), 0.3) : []
}

/** A comment on the learner's first lead. About their own leads they keep quiet: it would tell how long the suit is. */
function firstLead(p: Played): Occasion[] {
  if (!leads(p) || p.seat !== 0 || p.declarer === 0 || p.number > 0 || p.trump || p.game >= GRAND)
    return []
  const suit = leadOf(p.card, p.game)
  const length = p.before.hands[0].filter((x) => leadOf(x, p.game) === suit).length
  if (nextSeat(0) === p.declarer)
    return length >= 4 ? occasion('lead-long', regulars(1, 2), 0.22) : []
  return length <= 2 ? occasion('lead-short', regulars(1, 2), 0.22) : []
}

/** The suit of the previous trick has lost both its fulls, and the defender goes elsewhere. */
function fullsGone(p: Played): Occasion[] {
  const last = p.before.tricks.at(-1)
  const first = last?.cards[0]
  if (!leads(p) || p.seat === p.declarer || p.trump || !last || first === undefined) return []
  const suit = leadOf(first, p.game)
  if (suit === TRUMP || suit === leadOf(p.card, p.game) || last.winner !== p.seat) return []
  const seen = new Set(p.before.tricks.flatMap((t) => t.cards))
  const gone = seen.has(suit * 8 + RA) && seen.has(suit * 8 + R10)
  return gone ? occasion('fulls-gone', regulars(p.seat), 0.35) : []
}

/** The defender in the middle puts something high on a small card of the declarer. */
function secondHand(p: Played): Occasion[] {
  const led = p.before.trick[0]
  if (p.before.trick.length !== 1 || led === undefined) return []
  if (p.seat === p.declarer || p.before.leader !== p.declarer || isFull(led)) return []
  const high = rankOf(p.card) >= RK || isJack(p.card)
  const follows = leadOf(p.card, p.game) === leadOf(led, p.game) && rankOf(p.card) > rankOf(led)
  return high && follows ? occasion('second-hand', regulars(p.seat), 0.18) : []
}

function lateTrick({ done, declarer, defenders, number }: Played): Occasion[] {
  if (!done || done.winner === declarer || number < 7 || done.points < 20) return []
  return occasion('late-big-trick', regulars(...defenders), 0.6)
}

/** A defender puts a full on the trick of his partner. */
function smear({ done, declarer, defenders, game }: Played): Occasion[] {
  if (!done || done.winner === declarer) return []
  const partner = defenders.find((s) => s !== done.winner)
  const card = partner === undefined ? undefined : cardOf(done, partner)
  if (partner === undefined || card === undefined || !isFull(card) || isTrump(card, game)) return []
  return occasion('smear', regulars(partner, done.winner), done.points >= 20 ? 0.4 : 0.22)
}

/** The declarer's ace catches the king of the suit. */
function kingFalls({ done, declarer, game }: Played): Occasion[] {
  const lead = done?.cards[0]
  if (!done || lead === undefined || done.leader !== declarer || done.winner !== declarer) return []
  if (rankOf(lead) !== RA || isTrump(lead, game)) return []
  const king = done.cards.some((x) => rankOf(x) === RK && suitOf(x) === suitOf(lead))
  return king ? occasion('king-falls', regulars(1, 2), 0.45) : []
}

function bigTrick({ done }: Played): Occasion[] {
  return done && done.points >= 24 ? occasion('big-trick', regulars(done.winner, 1, 2), 0.35) : []
}

/**
 * The declarer has his 61. Only he knows the skat, so only a regular who plays alone can say this before the end. In a hand
 * game the skat is closed for the declarer as well.
 */
function sureWin({ before, after, declarer, done, number }: Played): Occasion[] {
  if (!done || after.phase !== 'play') return []
  const sure = (x: GameState): number =>
    pointsBySide(x).declarer + (x.pickedUp ? sumPoints(x.skat) : 0)
  if (sure(before) >= 61 || sure(after) < 61) return []
  const only = number <= 5 ? ['oma-blatt', 'gewonnen-verloren'] : ['gewonnen-verloren']
  return occasion('sure-win', regulars(declarer), 0.4, only)
}

const cardOf = (t: Trick, s: Seat): Card | undefined => t.cards[(s - t.leader + 3) % 3]

/** What the result gives occasion to say. */
export function verdicts(g: GameState): Occasion[] {
  const ramsch = g.ramsch?.result
  if (ramsch) {
    if (ramsch.march !== null) return occasion('march', regulars(1, 2), 1)
    return occasion(
      'ramsch-lost',
      regulars(1, 2).filter((s) => !ramsch.losers.includes(s)),
      0.6,
    )
  }
  if (!g.result || g.declarer === null || !g.contract) return []
  const played = g.tricks.length === 10
  return [
    ...(played && g.contract.game !== NULL ? onPoints(g, g.result) : []),
    // Now the cards may be talked about.
    ...(played && g.result.won
      ? regulars(1, 2).flatMap((s) => (s === g.declarer ? [] : weakHand(g, s)))
      : []),
    ...occasion('score', [1], 0.1),
  ]
}

function onPoints(g: GameState, r: Settlement): Occasion[] {
  // The last two tricks turned it.
  const late = g.tricks.slice(8).reduce((n, t) => n + (t.winner === g.declarer ? 0 : t.points), 0)
  const thrownAway = !r.won && !r.overbid && r.defenderPoints - late < 60
  return [
    ...(r.declarerPoints === 60 ? occasion('tie', [2, 1], 1) : []),
    ...(r.schneider ? occasion('schneider', [1, 2], 0.6) : []),
    ...(r.won && r.declarerPoints <= 63 ? occasion('just-made-it', [1, 2], 0.8) : []),
    ...(thrownAway ? occasion('lost', [2, 1], 0.6) : []),
  ]
}

/** The excuse of a beaten defender: a bit of every suit. */
function weakHand(g: GameState, s: Regular): Occasion[] {
  const hand = g.tricks.flatMap((t) => cardOf(t, s) ?? []).filter((c) => !isJack(c))
  const least = Math.min(...SUITS.map((x) => hand.filter((c) => suitOf(c) === x).length))
  if (least < 1) return []
  return occasion(
    'weak-hand',
    [s],
    0.2,
    least >= 2 ? ['von-jedem-dorf', 'bunter-hund'] : ['von-jedem-dorf'],
  )
}

export interface TalkRules {
  chatter: boolean
  coarse: boolean
  /** Ids said lately, oldest first. */
  recent: readonly string[]
  random: () => number
}

/** Decides whether somebody speaks up. Most of the time nobody does. */
export function speak(
  all: readonly Occasion[],
  rules: TalkRules,
): { seat: Regular; saying: Saying } | null {
  if (!rules.chatter) return null
  for (const o of all) {
    if (rules.random() >= o.chance) continue
    const by = o.by.filter((s, i) => i === 0 || rules.random() < PEOPLE[s].talk * 0.6)
    for (const seat of by) {
      const coarse = rules.coarse && PEOPLE[seat].coarse
      const pool = sayingsFor(o.cue, coarse).filter(
        (s) => !rules.recent.includes(s.id) && (!o.only || o.only.includes(s.id)),
      )
      if (pool.length > 0) return { seat, saying: pool[Math.floor(rules.random() * pool.length)]! }
    }
  }
  return null
}
