/** Level 7: what a bid gives away, which cards must be where, and the last three tricks. */

import { SEAT_NAME } from '../../../content/labels.ts';
import {
  apply,
  BASE_VALUE,
  type BidState,
  type Card,
  cardText,
  DECK,
  type Game,
  GRAND,
  isJack,
  isTrump,
  isVoid,
  knowledge,
  type Lead,
  leadOf,
  NULL,
  newGame,
  nextBid,
  RA,
  RJ,
  rankOf,
  type Seat,
  SUIT_NAME,
  sortHand,
  suitOf,
  TRUMP,
  type Trick,
  trumpOrder,
  viewOf,
} from '../../../engine/index.ts';
import { cap, chance, gameWord, int, list, mixed, pick, type Random, stream, word } from './common.ts';
import { gamesWorth } from './herz.ts';
import { leadName, leadsOf } from './kontra.ts';
import { nextDeal, playTricks } from './sim.ts';

// ----------------------------------------------------------------------------------- what the bid gives away

/** One way a stop can be true. */
export interface Reading {
  game: Game;
  /** Matadors; null for Null. */
  with: boolean | null;
  run: number;
  /** Cards the bidder holds in that case, and cards the bidder does not hold. */
  holds: Card[];
  lacks: Card[];
}

/**
 * Every way a bidder can have a game worth exactly `stop`, given the cards you hold yourself. This assumes that
 * people go to their limit and no further, which is the right first guess at the table.
 */
export function readings(stop: number, mine: readonly Card[] = []): Reading[] {
  const out: Reading[] = [];
  for (const w of gamesWorth(stop)) {
    if (w.game === NULL) {
      out.push({ game: NULL, with: null, run: 0, holds: [], lacks: [] });
      continue;
    }
    const order = trumpOrder(w.game);
    const top = order.slice(0, w.run);
    const next = order.slice(w.run, w.run + 1);
    out.push({ game: w.game, with: true, run: w.run, holds: top, lacks: next });
    out.push({ game: w.game, with: false, run: w.run, holds: next, lacks: top });
  }
  return out.filter((x) => !x.holds.some((c) => mine.includes(c)));
}

/** Fewer trumps than this, and nobody goes that far. */
const FEWEST = { suit: 5, grand: 2 };

/** Can the bidder hold enough trumps for this, or do you see too many of them yourself? */
export function believable(x: Reading, mine: readonly Card[]): boolean {
  if (x.game === NULL) return true;
  const could = trumpOrder(x.game).filter((c) => !mine.includes(c) && !x.lacks.includes(c));
  return could.length >= (x.game === GRAND ? FEWEST.grand : FEWEST.suit);
}

/** Which of the two black jacks: both, only the jack of clubs, only the jack of spades, neither. */
export type BlackJacks = 'both' | 'clubs' | 'spades' | 'neither';
const CJ = 3 * 8 + RJ;
const SJ = 2 * 8 + RJ;

function blackJacks(x: Reading): BlackJacks | null {
  if (x.with === null) return null;
  const c = x.holds.includes(CJ);
  const s = x.holds.includes(SJ);
  // With 1: the jack of spades is missing. Without 1: the jack of clubs is.
  return c && s ? 'both' : c ? 'clubs' : s ? 'spades' : 'neither';
}

export interface StopQuestion {
  dealer: Seat;
  bidding: BidState;
  /** The player who dropped out, and the last number they agreed to. */
  who: 1 | 2;
  stop: number;
  /** The number that was too much. */
  next: number;
  /** Your own cards; empty on the first step, where they do not matter. */
  hand: Card[];
  kind: 'game' | 'jacks';
  /** Right answers to "what is the game?" */
  games: Game[];
  jacks: BlackJacks | null;
  readings: Reading[];
}

const PLAIN = [18, 20, 22, 23, 24, 27, 30, 33, 40, 44];

/** Left and Right bid against each other while you, the dealer, listen. `who` gives up after `stop`. */
function duel(
  who: 1 | 2,
  stop: number,
  hand: readonly Card[],
  r: Random,
): { bidding: BidState; dealer: Seat } {
  // Dealer 0: Left is forehand and listens, Right is middlehand and calls.
  const rest = mixed(
    r,
    DECK.filter((c) => !hand.includes(c)),
  );
  let g = newGame(0, 0, {
    hands: [[...hand], rest.slice(0, 10), rest.slice(10, 20)],
    skat: [rest[20]!, rest[21]!],
  });
  const limit = (s: Seat): number => (s === who ? stop : 999);
  while (g.bidding.stage === 'middle-vs-fore') {
    const b = g.bidding;
    if (b.turn === b.listener) g = apply(g, limit(b.turn) >= b.value ? { type: 'hold' } : { type: 'pass' });
    else {
      const n = nextBid(b.value)!;
      g = apply(g, n <= limit(b.turn) ? { type: 'bid', value: n } : { type: 'pass' });
    }
  }
  return { bidding: g.bidding, dealer: 0 };
}

/** The numbers a question may be about. */
function stopsFor(step: number, kind: StopQuestion['kind']): readonly number[] {
  if (step <= 1) return PLAIN.slice(0, 8);
  if (kind === 'game') return [36, 48];
  return step === 2 ? [18, 20, 22, 24, 27, 30, 33] : [27, 30, 33, 36, 40, 44, 45, 48, 50];
}

/** The black jacks, if your own cards settle where they are, and only because of your own cards. */
function settledJacks(left: readonly Reading[], all: readonly Reading[]): BlackJacks | null {
  const answers = new Set(left.map(blackJacks));
  return answers.size === 1 && left.length < all.length ? [...answers][0]! : null;
}

export function stopQuestion(seed: number, step: number): StopQuestion {
  const r = stream('stops-at', seed);
  const who = pick(r, [1, 2] as const);
  for (;;) {
    const kind = step >= 2 && chance(r, step === 2 ? 0.55 : 0.85) ? 'jacks' : 'game';
    const stop = pick(r, stopsFor(step, kind));
    const hand = step <= 1 ? [] : mixed(r, DECK).slice(0, 10);
    const all = readings(stop);
    const left = readings(stop, hand);
    if (!left.length || !left.every((x) => believable(x, hand))) continue;
    const games = [...new Set(left.map((x) => x.game))];
    const jacks = kind === 'jacks' ? settledJacks(left, all) : null;
    const clear =
      kind === 'jacks'
        ? jacks !== null
        : step <= 1 || (games.length === 1 && new Set(all.map((x) => x.game)).size > 1);
    if (!clear) continue;
    const { bidding, dealer } = duel(who, stop, hand.length ? hand : mixed(r, DECK).slice(0, 10), r);
    return {
      dealer,
      bidding,
      who,
      stop,
      next: nextBid(stop)!,
      hand: sortHand(hand, GRAND),
      kind,
      games,
      jacks,
      readings: left,
    };
  }
}

const texts = (cs: readonly Card[]): string => list(cs.map((c) => cardText(c)));

const JACKS_TEXT: Record<BlackJacks, string> = {
  both: 'both black jacks',
  clubs: '♣J, but not ♠J',
  spades: '♠J, but not ♣J',
  neither: 'neither black jack',
};
export const jacksText = (j: BlackJacks): string => JACKS_TEXT[j];

export function whyStop(q: StopQuestion): string {
  const name = SEAT_NAME[q.who];
  const all = readings(q.stop);
  const worth = gamesWorth(q.stop);
  const sums = worth
    .map((w) =>
      w.game === NULL
        ? `${q.stop} is ${w.ouvert ? (w.hand ? 'Null open from the hand' : 'open Null') : w.hand ? 'Null from the hand' : 'Null'}, a fixed price`
        : `${w.run + 1} × ${BASE_VALUE[w.game]} is ${gameWord(w.game)} with or without ${w.run}`,
    )
    .join(', and ');
  const base = `${name} went along to ${q.stop} and not to ${q.next}. ${cap(sums)}.`;
  const out = all.filter((x) => !q.readings.includes(x) && !q.readings.some((y) => same(x, y)));
  if (!q.hand.length || !out.length) return base;
  const blocked = [...new Set(out.flatMap((x) => x.holds.filter((c) => q.hand.includes(c))))].sort(
    (a, b) => b - a,
  );
  const left = q.readings
    .map((x) => `${gameWord(x.game)} ${x.with ? 'with' : 'without'} ${x.run}`)
    .filter((x, i, a) => a.indexOf(x) === i);
  const one = q.readings.length === 1 ? q.readings[0]! : null;
  const extra =
    q.kind === 'jacks' && one
      ? ` That hand has ${texts(one.holds)}${one.holds.some(isJack) ? '' : ' and no jack at all'}.`
      : '';
  return `${cap(sums)}. You hold ${texts(blocked)} yourself, so only ${list(left)} ${left.length === 1 ? 'is' : 'are'} left.${extra}`;
}

const same = (a: Reading, b: Reading): boolean => a.game === b.game && a.with === b.with && a.run === b.run;

// ---------------------------------------------------------------------------------------- rebuild the hand

export interface RebuildQuestion extends Hidden {
  declarer: 1 | 2;
  partner: 1 | 2;
  /** Your cards at the start and now. */
  hand: Card[];
  now: Card[];
  tricks: Trick[];
  /** Cards the declarer must hold, if nobody put a trump or an ace into the skat. */
  must: Card[];
  trumps: number;
  /** What the declarer really held. Shown afterwards. */
  truth: Card[];
}

/** Places an unseen card can be. */
type Place = 'declarer' | 'partner' | 'skat';
const PLACES: readonly Place[] = ['declarer', 'partner', 'skat'];

/** What a defender knows about the cards of the two others. */
export interface Hidden {
  game: Game;
  unseen: readonly Card[];
  /** What each has shown out of. */
  voids: { declarer: readonly Lead[]; partner: readonly Lead[] };
  /** Cards still in the declarer's hand. The skat has two, the partner the rest. */
  cardsLeft: number;
}

/**
 * Where each unseen card can be: nobody holds a suit they have shown out of, hands have the right size, and the skat
 * holds two cards that are neither trumps nor aces. A place is possible if the other cards still fit once this card is
 * there; by Hall's theorem that can be read off by counting.
 */
export function placesOf({ game, unseen, voids, cardsLeft }: Hidden): Map<Card, Place[]> {
  const size = { declarer: cardsLeft, partner: unseen.length - 2 - cardsLeft, skat: 2 };
  const may = (c: Card, at: Place): boolean =>
    at === 'skat' ? !isTrump(c, game) && rankOf(c) !== RA : !voids[at].includes(leadOf(c, game));
  const allowed = unseen.map((c) => PLACES.filter((at) => may(c, at)));
  const sets = [0, 1, 2, 3, 4, 5, 6].map((n) => PLACES.filter((_, i) => (n >> i) & 1));
  const fits = (all: readonly (readonly Place[])[]): boolean =>
    sets.every((set) => {
      const room = set.reduce((n, at) => n + size[at], 0);
      return all.filter((ps) => ps.every((at) => set.includes(at))).length <= room;
    });
  return new Map(
    unseen.map((c, i) => [
      c,
      allowed[i]!.filter((at) => fits(allowed.map((ps, j) => (j === i ? [at] : ps)))),
    ]),
  );
}

/** Cards that are with the declarer in every layout that fits. */
export const mustHold = (h: Hidden): Card[] =>
  [...placesOf(h)].filter(([, at]) => at.length === 1 && at[0] === 'declarer').map(([c]) => c);

const REBUILD: readonly [number, number][] = [
  [4, 6],
  [6, 7],
  [5, 6],
];

export function rebuildQuestion(seed: number, step: number): RebuildQuestion {
  const r = stream('rebuild-the-hand', seed);
  const [lo, hi] = REBUILD[Math.min(step, 3) - 1]!;
  for (;;) {
    const g = nextDeal(r, { declarer: [1, 2] });
    const { game } = g.contract!;
    if (game >= 4 || g.skat.some((c) => isTrump(c, game) || rankOf(c) === RA)) continue;
    const n = int(r, lo, hi);
    const states = playTricks(g, n);
    if (states.length <= n || states.at(-1)!.phase !== 'play') continue;
    const end = states.at(-1)!;
    const v = viewOf(end, 0);
    const k = knowledge(v);
    const declarer = end.declarer as 1 | 2;
    const partner = (3 - declarer) as 1 | 2;
    if (!isVoid(k, partner, TRUMP) || k.trumpsOut.length < 1) continue;
    const side = (seat: Seat): Lead[] => leadsOf(game).filter((l) => isVoid(k, seat, l));
    const hidden: Hidden = {
      game,
      unseen: sortHand(k.unseen, game),
      voids: { declarer: side(declarer), partner: side(partner) },
      cardsLeft: k.cardsLeft[declarer],
    };
    const must = mustHold(hidden);
    // Ask only what follows from watching: partner's voids place every trump and ace of those suits.
    const plain = k.unseen.filter(
      (c) => isVoid(k, partner, leadOf(c, game)) && (isTrump(c, game) || rankOf(c) === RA),
    );
    if (must.length !== plain.length || !plain.every((c) => must.includes(c))) continue;
    if (step >= 2 && (must.length < 2 || must.length > 5)) continue;
    // Beyond the first step there should be more to it than trumps: an ace to place, or a card that may just as
    // well lie in the skat.
    const doubtful = k.unseen.some((c) => isVoid(k, partner, leadOf(c, game)) && !must.includes(c));
    if (step >= 2 && !doubtful && must.every((c) => isTrump(c, game)) && chance(r, 0.8)) continue;
    return {
      ...hidden,
      declarer,
      partner,
      hand: sortHand(g.hands[0], game),
      now: sortHand(end.hands[0], game),
      tricks: end.tricks,
      must: sortHand(must, game),
      trumps: k.trumpsOut.length,
      truth: sortHand(end.hands[declarer], game),
    };
  }
}

export function whyRebuild(q: RebuildQuestion): string {
  const partner = SEAT_NAME[q.partner];
  const trumps = q.must.filter((c) => isTrump(c, q.game));
  const aces = q.must.filter((c) => !isTrump(c, q.game));
  const all =
    trumps.length === 1
      ? 'the last one is'
      : trumps.length === 2
        ? 'the last two are'
        : `all ${word(trumps.length)} are`;
  const first = `${partner} has shown out of trumps, so ${all} with the declarer: ${texts(trumps)}.`;
  if (!aces.length) return first;
  const suits = list(
    aces.map((c) => SUIT_NAME[suitOf(c)]!),
    'or',
  );
  return `${first} ${partner} has no ${suits} either, and hardly anybody puts an ace away: ${texts(aces)} ${aces.length === 1 ? 'is' : 'are'} there too.`;
}

/** Unseen cards in a suit partner lacks that could still lie in the skat. */
export const maybe = (q: RebuildQuestion): Card[] =>
  q.unseen.filter((c) => !q.must.includes(c) && q.voids.partner.includes(leadOf(c, q.game)));

/** The whole explanation: first what is wrong with the cards you have marked, then what is certain and why. */
export function aboutRebuilt(q: RebuildQuestion, marked: readonly Card[]): string {
  const places = placesOf(q);
  const wrong = marked.filter((c) => !q.must.includes(c));
  const theirs = sortHand(
    wrong.filter((c) => places.get(c)!.includes('partner')),
    q.game,
  );
  const missing = q.must.filter((c) => !marked.includes(c));
  const doubtful = maybe(q);
  const inSkat = doubtful.length ? `${texts(doubtful)} may just as well lie in the skat.` : '';
  const suits = [...new Set(theirs.map((c) => leadName(leadOf(c, q.game), q.game)))];
  const early = wrong.some((c) => doubtful.includes(c));
  return [
    theirs.length &&
      `${texts(theirs)} may be with ${SEAT_NAME[q.partner]}, who has not run out of ${list(suits, 'or')} so far.`,
    early && inSkat,
    marked.length &&
      !wrong.length &&
      missing.length &&
      `${texts(missing)} ${missing.length === 1 ? 'is' : 'are'} missing.`,
    whyRebuild(q),
    !early && inSkat,
  ]
    .filter(Boolean)
    .join(' ');
}
