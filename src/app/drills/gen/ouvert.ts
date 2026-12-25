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
  type Knowledge,
  knowledge,
  type Lead,
  leadOf,
  legalCards,
  NULL,
  newGame,
  nextBid,
  RA,
  RJ,
  rankOf,
  type Seat,
  SUIT_NAME,
  sortHand,
  strength,
  suitOf,
  sumPoints,
  TRUMP,
  type Trick,
  trumpOrder,
  viewOf,
} from '../../../engine/index.ts';
import { cap, chance, gameWord, int, list, mixed, pick, type Random, stream, word } from './common.ts';
import { after, best, type Ending, linesOf } from './endgame.ts';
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

export function stopQuestion(seed: number, step: number): StopQuestion {
  const r = stream('stops-at', seed);
  const who = pick(r, [1, 2] as const);
  for (;;) {
    const kind = step >= 2 && chance(r, step === 2 ? 0.55 : 0.85) ? 'jacks' : 'game';
    const stop =
      step <= 1
        ? pick(r, PLAIN.slice(0, 8))
        : kind === 'game'
          ? pick(r, [36, 48])
          : pick(r, step === 2 ? [18, 20, 22, 24, 27, 30, 33] : [27, 30, 33, 36, 40, 44, 45, 48, 50]);
    const hand = step <= 1 ? [] : mixed(r, DECK).slice(0, 10);
    const all = readings(stop);
    const left = readings(stop, hand);
    if (!left.length) continue;
    const games = [...new Set(left.map((x) => x.game))];
    let jacks: BlackJacks | null = null;
    if (kind === 'jacks') {
      const answers = new Set(left.map(blackJacks));
      // Your own cards have to settle it, and something has to be ruled out by them.
      if (answers.size !== 1 || left.length === all.length) continue;
      jacks = [...answers][0]!;
      if (jacks === null) continue;
    } else if (step >= 2 && (games.length !== 1 || new Set(all.map((x) => x.game)).size < 2)) continue;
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

export interface RebuildQuestion {
  game: Game;
  declarer: 1 | 2;
  partner: 1 | 2;
  /** Your cards at the start and now. */
  hand: Card[];
  now: Card[];
  tricks: Trick[];
  /** Cards you cannot see: the declarer's, your partner's and the skat. */
  unseen: Card[];
  /** What each of the other two has shown out of. */
  voids: { declarer: Lead[]; partner: Lead[] };
  /** Cards still in the declarer's hand. */
  cardsLeft: number;
  /** Cards the declarer must hold, if nobody put a trump or an ace into the skat. */
  must: Card[];
  trumps: number;
  /** What the declarer really held. Shown afterwards. */
  truth: Card[];
}

/** Places an unseen card can be. */
type Bin = 0 | 1 | 2; // declarer, partner, skat

/**
 * Cards that are with the declarer in every layout that fits: nobody holds a suit they have shown out of, hands
 * have the right size, and the skat holds two cards that are neither trumps nor aces. A card is certain if moving
 * it anywhere else leaves no layout at all; by Hall's theorem that can be read off by counting.
 */
export function mustHold(
  k: Pick<Knowledge, 'game' | 'unseen' | 'voids' | 'cardsLeft'>,
  declarer: Seat,
  partner: Seat,
): Card[] {
  const size = [k.cardsLeft[declarer], k.cardsLeft[partner], 2];
  const may = (c: Card, b: Bin): boolean => {
    if (b === 2) return !isTrump(c, k.game) && rankOf(c) !== RA;
    return ((k.voids[b === 0 ? declarer : partner] >> leadOf(c, k.game)) & 1) === 0;
  };
  const allowed = k.unseen.map((c) =>
    ([0, 1, 2] as Bin[]).reduce<number>((m, b) => m | (may(c, b) ? 1 << b : 0), 0),
  );
  const fits = (masks: readonly number[]): boolean => {
    for (let set = 0; set < 8; set++) {
      const room = size.reduce((n, x, b) => n + ((set >> b) & 1 ? x : 0), 0);
      if (masks.filter((m) => (m & ~set) === 0).length > room) return false;
    }
    return true;
  };
  return k.unseen.filter((_, i) => {
    const elsewhere = [1, 2].filter((b) => (allowed[i]! >> b) & 1);
    return !elsewhere.some((b) => fits(allowed.map((m, j) => (j === i ? 1 << b : m))));
  });
}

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
    const must = mustHold(k, declarer, partner);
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
    const side = (s: Seat): Lead[] => leadsOf(game).filter((l) => isVoid(k, s, l));
    return {
      game,
      declarer,
      partner,
      hand: sortHand(g.hands[0], game),
      now: sortHand(end.hands[0], game),
      tricks: end.tricks,
      unseen: sortHand(k.unseen, game),
      voids: { declarer: side(declarer), partner: side(partner) },
      cardsLeft: k.cardsLeft[declarer],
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

// -------------------------------------------------------------------------------------- the last three tricks

/** "Left has no hearts." */
export interface Fact {
  seat: 1 | 2;
  lead: Lead;
}

export interface LastQuestion {
  game: Game;
  declarer: Seat;
  ending: Ending;
  hand: Card[];
  legal: Card[];
  /** Points your side still needs, and points that are left to win, the cards on the table included. */
  need: number;
  left: number;
  /** The one card that gets there. */
  answer: Card;
  /** Points for your side after each legal card with best play by everybody, and how it goes. */
  lines: Map<Card, { points: number; cards: Card[] }>;
  /** Closed hands: the cards you cannot see and just enough facts to place every one. Null if all are open. */
  closed: { unseen: Card[]; facts: Fact[] } | null;
}

/** Every way to split `unseen` between Left and Right that agrees with the facts. Returns Left's cards. */
export function layouts(
  unseen: readonly Card[],
  sizeLeft: number,
  facts: readonly Fact[],
  game: Game,
): Card[][] {
  const found: Card[][] = [];
  const barred = (seat: 1 | 2, c: Card): boolean =>
    facts.some((f) => f.seat === seat && f.lead === leadOf(c, game));
  const add = (i: number, left: Card[]): void => {
    if (left.length > sizeLeft || i - left.length > unseen.length - sizeLeft) return;
    if (i === unseen.length) {
      found.push(left);
      return;
    }
    const c = unseen[i]!;
    if (!barred(1, c)) add(i + 1, [...left, c]);
    if (!barred(2, c)) add(i + 1, left);
  };
  add(0, []);
  return found;
}

/**
 * The smallest set of true "has none left" facts that leaves one layout, or null if even all of them together do
 * not settle it.
 */
export function factsFor(e: Ending, r: Random): Fact[] | null {
  const unseen = [...e.hands[1], ...e.hands[2]];
  const classes = [...new Set(unseen.map((c) => leadOf(c, e.game)))];
  let facts = ([1, 2] as const).flatMap((seat): Fact[] =>
    classes
      .filter((lead) => !e.hands[seat].some((c) => leadOf(c, e.game) === lead))
      .map((lead) => ({ seat, lead })),
  );
  const single = (fs: readonly Fact[]): boolean =>
    layouts(unseen, e.hands[1].length, fs, e.game).length === 1;
  if (!single(facts)) return null;
  for (const f of mixed(r, facts)) {
    const fewer = facts.filter((x) => x !== f);
    if (single(fewer)) facts = fewer;
  }
  return facts;
}

/** Step 1: all cards open, you lead. Step 2: closed, but every card can be placed. Step 3: also inside a trick. */
export function lastQuestion(seed: number, step: number): LastQuestion {
  const r = stream('last-three', seed);
  for (;;) {
    // Closed hands belong to the declarer: only he knows the skat.
    const start = nextDeal(r, { declarer: step >= 2 || chance(r, 0.5) ? [0] : [1, 2] });
    const { game } = start.contract!;
    if (game === NULL) continue;
    const states = playTricks(start, 7);
    const end = states.at(-1)!;
    if (states.length < 8 || end.phase !== 'play') continue;
    const inside = step >= 3 && chance(r, 0.5);
    if (inside ? end.leader === 0 : end.leader !== 0) continue;
    // The real ending, then the other ways these six cards could lie.
    const unseen = [...end.hands[1], ...end.hands[2]];
    const ways = [end.hands[1], ...mixed(r, layouts(unseen, 3, [], game))];
    for (const left of ways.slice(0, 12)) {
      const right = unseen.filter((c) => !left.includes(c));
      let e: Ending = {
        game,
        declarer: end.declarer!,
        hands: [end.hands[0], left, right],
        leader: end.leader,
        trick: [],
      };
      // Inside a trick the others lead and follow with their best cards.
      while ((e.leader + e.trick.length) % 3 !== 0) e = after(e, best(e).cards[0]!).next;
      const q = askEnding(e, step, r);
      if (q) return q;
    }
  }
}

function askEnding(e: Ending, step: number, r: Random): LastQuestion | null {
  const { game, declarer } = e;
  const legal = legalCards(e.hands[0], e.trick, game);
  if (legal.length < 2) return null;
  let closed: LastQuestion['closed'] = null;
  if (step >= 2) {
    const facts = factsFor(e, r);
    if (!facts?.length) return null;
    closed = { unseen: sortHand([...e.hands[1], ...e.hands[2]], game), facts };
  }
  const left = sumPoints([...e.hands.flat(), ...e.trick]);
  const lines = new Map(
    [...linesOf(e)].map(([c, line]) => [
      c,
      { points: declarer === 0 ? line.points : left - line.points, cards: line.cards },
    ]),
  );
  const [top, second] = [...lines].sort((a, b) => b[1].points - a[1].points);
  if (!top || !second || top[1].points <= second[1].points) return null;
  // One card reaches the target, every other one falls short.
  const need = int(r, Math.max(second[1].points + 1, top[1].points - 6), top[1].points);
  if (need < 5) return null;
  // The strongest card is the obvious try. Later it is wrong more often than not.
  const strongest = [...legal].sort(
    (a, b) => leadOf(b, game) - leadOf(a, game) || strength(b, game) - strength(a, game),
  )[0];
  if (step >= 2 && top[0] === strongest && chance(r, 0.6)) return null;
  return {
    game,
    declarer,
    ending: e,
    hand: sortHand(e.hands[0], game),
    legal,
    need,
    left,
    answer: top[0],
    lines,
    closed,
  };
}

const need = (n: number): string => (n === 1 ? 'one point' : `${n} points`);

/** Why the answer works, or what the chosen card would have brought. */
export function whyLast(q: LastQuestion, chosen: Card): string {
  const good = q.lines.get(q.answer)!;
  const base = `${cardText(q.answer)} brings ${need(good.points)} against the best play.`;
  if (chosen === q.answer) return `${base} Every other card stops short of ${q.need}.`;
  const mine = q.lines.get(chosen)!;
  return `${cardText(chosen)} gets you only ${mine.points} of the ${q.need} you need. ${base}`;
}

/** The facts as sentences, one per player. */
export function factText(q: LastQuestion): string[] {
  if (!q.closed) return [];
  return ([1, 2] as const).flatMap((seat): string[] => {
    const leads = q.closed!.facts.filter((f) => f.seat === seat).map((f) => leadName(f.lead, q.game));
    return leads.length ? [`${SEAT_NAME[seat]} has no ${list(leads, 'or')} left.`] : [];
  });
}
