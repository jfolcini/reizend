/** Shuffles until the cards fit the wish of the learner. */
import { declarerChance, type Heard, SAY_BELOW } from '../../ai/defense.ts'
import { SimpleAi } from '../../ai/index.ts'
import type { BidAdvice } from '../../ai/types.ts'
import {
  type Card,
  type Game,
  type GameState,
  GRAND,
  type HouseRules,
  NULL,
  newGame,
  type Seat,
  toMask,
  viewOf,
} from '../../engine/index.ts'
import type { Regular } from './people.ts'
import { passedOut, type Wish } from './state.ts'

export interface Dealer {
  random: () => number
  /** What somebody really thinks of these cards: the coach for the learner, the regulars for themselves. */
  mine: (g: GameState) => Promise<BidAdvice>
  theirs: (g: GameState, seat: Regular) => Promise<BidAdvice>
  /** The learner has not read about Grand and Null yet, so nobody should play one against him when he wants to defend. */
  suitsOnly: boolean
  /** The cards on the table are not the ones that were asked about: start afresh. */
  forget: () => void
  /** Is anybody still waiting for this deal? */
  live: () => boolean
}

/** After this many milliseconds a deal that fits by rule of thumb is good enough. */
const LONG_ENOUGH = 5000
const TRIES = 400
/** One hand in a hundred wants to be a Null, and not many more ask for a Kontra. */
const MANY_TRIES = 4000
/** After so many the page may draw and listen: all of them in one go would hold it up for a tenth of a second. */
const HANDFUL = 64
const breathe = (): Promise<void> => new Promise((done) => setTimeout(done))

const newSeed = (random: () => number): number => 1 + Math.floor(random() * 99_999)

/**
 * Whoever wishes for a Ramsch gets one, whatever happens at this table when everybody passes. And whoever wishes to think
 * about a Kontra may say it, even with a hand that passed at 18.
 */
export function rulesFor(wish: Wish, rules: HouseRules, pub: HouseRules): HouseRules {
  if (wish === 'kontra') return { ...rules, kontra: 'anyone' }
  return wish === 'ramsch' && rules.ramsch === 'off'
    ? { ...rules, ramsch: pub.ramsch === 'off' ? 'plain' : pub.ramsch }
    : rules
}

/**
 * Is Kontra a real question with these ten cards? `yes`: the hand ought to say it. `tempting`: it only looks like that, and
 * nobody should learn that the answer is always the same. `heard`: what the auction has told the learner.
 */
export function kontraQuestion(
  hand: readonly Card[],
  game: Game,
  heard: Heard,
): 'yes' | 'tempting' | null {
  const chance = declarerChance(toMask(hand), game, heard)
  if (chance < SAY_BELOW) return 'yes'
  return chance < SAY_BELOW + 0.15 ? 'tempting' : null
}

/** What everybody thinks of their cards, the learner first. */
type Hands = readonly [BidAdvice, BidAdvice, BidAdvice]

interface Wanted {
  wish: Wish
  suitsOnly: boolean
  /** For a Kontra: a hand that is worth one, or one that only looks like it. */
  question: 'yes' | 'tempting'
}

/** What two defenders will have said when they give up: each as far as the own cards go. */
const saidBy = (me: BidAdvice, partner: BidAdvice): Heard => ({
  partner: partner.limit >= 18 ? partner.limit : 0,
  bid: Math.max(18, me.limit, partner.limit),
})

/** Do these hands (the learner's first) make the deal that was wished for? */
function fits(
  { wish, suitsOnly, question }: Wanted,
  g: GameState,
  [me, left, right]: Hands,
): boolean {
  const other = left.limit >= right.limit ? left : right
  const mine = me.limit >= 18 && me.limit > other.limit
  const best = (x: BidAdvice): Game | undefined => x.games[0]?.game
  const against = (): Game | null => {
    const game = best(other) ?? null
    const lower = other.limit >= 18 && me.limit < other.limit
    return lower && !(suitsOnly && (game ?? 0) >= GRAND) ? game : null
  }
  switch (wish) {
    case 'alone': {
      return mine
    }
    case 'grand': {
      return mine && best(me) === GRAND
    }
    case 'null': {
      return mine && best(me) === NULL
    }
    case 'defend': {
      return against() !== null
    }
    case 'kontra': {
      const game = against()
      const heard = saidBy(me, other === left ? right : left)
      return game !== null && kontraQuestion(g.hands[0], game, heard) === question
    }
    case 'ramsch': {
      return me.limit < 18 && other.limit < 18
    }
    default: {
      return true
    }
  }
}

const simple = new SimpleAi()
const guess = (g: GameState, s: Seat): Promise<BidAdvice> => simple.bid(viewOf(g, s))
const guessed = async (g: GameState): Promise<Hands> => [
  await guess(g, 0),
  await guess(g, 1),
  await guess(g, 2),
]

/** Asks one after the other, and nobody any more once the deal is not wanted: the answers would go to the next one. */
async function asked(g: GameState, d: Dealer): Promise<Hands | null> {
  const mine = await d.mine(g)
  if (!d.live()) return null
  const first = await d.theirs(g, 1)
  if (!d.live()) return null
  return [mine, first, await d.theirs(g, 2)]
}

/**
 * The start of the next deal: the first word of the auction, or the first card of a Ramsch. Null if nobody is waiting
 * for it any more; whatever has been forgotten or asked since then belongs to somebody else.
 */
export async function deal(
  wish: Wish,
  dealer: Seat,
  rules: HouseRules,
  d: Dealer,
): Promise<GameState | null> {
  const start = (seed: number): GameState => {
    const g = newGame(seed, dealer, undefined, rules)
    return wish === 'ramsch' ? passedOut(g) : g
  }
  if (wish === 'any') return start(newSeed(d.random))
  const until = Date.now() + LONG_ENOUGH
  let candidate = 0
  const tries = wish === 'null' || wish === 'kontra' ? MANY_TRIES : TRIES
  const wanted: Wanted = {
    wish,
    suitsOnly: d.suitsOnly,
    question: d.random() < 0.6 ? 'yes' : 'tempting',
  }
  for (let i = 0; i < tries && d.live(); i++) {
    if (i % HANDFUL === HANDFUL - 1) await breathe()
    const seed = newSeed(d.random)
    const g = newGame(seed, dealer, undefined, rules)
    if (!fits(wanted, g, await guessed(g))) continue
    if (!d.live()) return null
    candidate = seed
    if (Date.now() > until) break
    d.forget()
    try {
      const hands = await asked(g, d)
      if (hands && d.live() && fits(wanted, g, hands)) return start(seed)
    } catch {
      break
    }
  }
  if (!d.live()) return null
  d.forget()
  return start(candidate || newSeed(d.random))
}
