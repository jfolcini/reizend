/**
 * Reading a Ramsch. There is no declarer and no partner, and points are what nobody wants, so a position is a different thing
 * here than in read.ts. As there, everything comes from the `View` of one seat.
 */
import { dealLayouts } from '../ai/layouts.ts';
import {
  beats,
  type Card,
  isDud,
  isFull,
  isJack,
  isVoid,
  type Knowledge,
  knowledge,
  type Lead,
  leadOf,
  legalCards,
  nextSeat,
  pointsOf,
  RAMSCH,
  rng,
  type Seat,
  type Suit,
  seatTally,
  strength,
  sumPoints,
  TRUMP,
  type View,
  winningIndex,
} from '../engine/index.ts';
import type { Names } from './types.ts';

export const SEATS: readonly Seat[] = [0, 1, 2];

/** One suit without its jack, as the player sees it. */
export interface PlainSuit {
  suit: Suit;
  /** My cards, highest first. */
  mine: Card[];
  /** Cards I cannot place, highest first. */
  out: Card[];
  /** How often the suit has been led. */
  rounds: number;
}

export interface RamschPos {
  v: View;
  k: Knowledge;
  me: Seat;
  /** The two others, in the order in which they play after me. */
  others: readonly [Seat, Seat];
  legal: Card[];
  /** 0 = I lead, 1 = I play second, 2 = I play last. */
  turn: 0 | 1 | 2;
  /** What was led in this trick, and the card on top with its owner. */
  lead: Lead | null;
  top: Card | null;
  topSeat: Seat | null;
  /** Points on the table. */
  pot: number;
  /** Who still plays to this trick after me. */
  after: readonly Seat[];
  /** Tricks still to be played, this one included. */
  left: number;
  points: readonly [number, number, number];
  tricks: readonly [number, number, number];
  /** Whoever has the most points so far. Nobody as long as there are none. */
  ahead: readonly Seat[];
  /** The one player who has taken every trick so far. */
  sweeper: Seat | null;
  /** Mine, highest first. */
  jacks: Card[];
  jacksOut: Card[];
  suits: readonly [PlainSuit, PlainSuit, PlainSuit, PlainSuit];
  /** A number that depends only on the position. It picks wordings and seeds the sampling. */
  salt: number;
  names: Names | null;
}

const down = (a: Card, b: Card): number => strength(b, RAMSCH) - strength(a, RAMSCH);

export const isRamsch = (v: View): boolean => v.contract?.game === RAMSCH;

export function readRamsch(v: View, names: Names | null = null): RamschPos {
  const k = knowledge(v);
  const { points, tricks } = seatTally(v.tricks);
  const rounds = [0, 0, 0, 0, 0];
  for (const t of v.tricks) rounds[leadOf(t.cards[0]!, RAMSCH)]!++;
  if (v.trick.length) rounds[leadOf(v.trick[0]!, RAMSCH)]!++;
  const plain = (suit: Suit): PlainSuit => ({
    suit,
    mine: v.hand.filter((c) => leadOf(c, RAMSCH) === suit).sort(down),
    out: [...k.suitOut[suit]].sort(down),
    rounds: rounds[suit]!,
  });
  let salt = (v.dealer * 31 + v.seat * 7 + v.tricks.length * 13 + v.trick.length) >>> 0;
  for (const c of [...v.hand, ...v.trick]) salt = Math.imul(salt ^ (c + 1), 0x01000193) >>> 0;
  const most = Math.max(...points);
  const left = nextSeat(v.seat);
  return {
    v,
    k,
    me: v.seat,
    others: [left, nextSeat(left)],
    legal: v.phase === 'play' ? legalCards(v.hand, v.trick, RAMSCH) : [],
    turn: Math.min(2, v.trick.length) as 0 | 1 | 2,
    lead: v.trick.length ? leadOf(v.trick[0]!, RAMSCH) : null,
    top: v.trick.length ? v.trick[winningIndex(v.trick, RAMSCH)]! : null,
    topSeat: k.winning,
    pot: sumPoints(v.trick),
    after: k.playersAfter,
    left: v.hand.length,
    points,
    tricks,
    ahead: most > 0 ? SEATS.filter((s) => points[s] === most) : [],
    sweeper: v.tricks.length ? (SEATS.find((s) => tricks[s] === v.tricks.length) ?? null) : null,
    jacks: v.hand.filter(isJack).sort(down),
    jacksOut: [...k.trumpsOut].sort(down),
    suits: [plain(0), plain(1), plain(2), plain(3)],
    salt,
    names,
  };
}

/** Cards of the same kind that I cannot place, highest first. */
export const outOf = (p: RamschPos, l: Lead): Card[] => (l === TRUMP ? p.jacksOut : p.suits[l as Suit].out);
export const mineOf = (p: RamschPos, l: Lead): Card[] => (l === TRUMP ? p.jacks : p.suits[l as Suit].mine);
export const kin = (p: RamschPos, c: Card): Card[] => outOf(p, leadOf(c, RAMSCH));
export const higherOut = (p: RamschPos, c: Card): Card[] => kin(p, c).filter((x) => down(x, c) < 0);
export const lowerOut = (p: RamschPos, c: Card): Card[] => kin(p, c).filter((x) => down(x, c) > 0);

/** Two cards of mine that do the same job: worth the same, and nobody else has one in between. */
export function sameCard(p: RamschPos, a: Card, b: Card): boolean {
  if (a === b) return true;
  const l = leadOf(a, RAMSCH);
  if (l !== leadOf(b, RAMSCH) || pointsOf(a) !== pointsOf(b)) return false;
  const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
  return ![...p.k.unseen, ...p.v.trick].some((x) => leadOf(x, RAMSCH) === l && x > lo && x < hi);
}

// ---------------------------------------------------------------------------------------------------------
// What becomes of a card

/** One way the hidden cards may lie, by seat. */
type World = readonly [readonly Card[], readonly Card[], readonly Card[]];
const known = new WeakMap<RamschPos, World[]>();
const LAYOUTS = 160;

/** Random layouts that agree with what everybody has shown. */
function worlds(p: RamschPos): World[] {
  const cached = known.get(p);
  if (cached) return cached;
  const l = dealLayouts(p.v, p.k, LAYOUTS, rng(p.salt ^ 0x5bd1e995));
  const cardsOf = (mask: number): Card[] => p.k.unseen.filter((c) => (mask >>> c) & 1);
  const out = Array.from({ length: l.count }, (_, i): World => {
    const [a, b, c] = SEATS.map((s) => (s === p.me ? p.v.hand : cardsOf(l.hands[s][i]!)));
    return [a!, b!, c!];
  });
  known.set(p, out);
  return out;
}

/** Holds nothing lower than the card on top, but has to follow. */
function mustGoOver(hand: readonly Card[], lead: Lead, top: Card): boolean {
  const follow = hand.filter((c) => leadOf(c, RAMSCH) === lead);
  return follow.length > 0 && follow.every((c) => beats(c, top, RAMSCH));
}

/**
 * Chance that a card of mine takes this trick, if everybody behind me gets under whenever they can. That is how a Ramsch is
 * played, apart from the cheap tricks somebody takes on purpose.
 */
export function takes(p: RamschPos, c: Card): number {
  if (p.top !== null && !beats(c, p.top, RAMSCH)) return 0;
  if (!p.after.length) return 1;
  const lead = p.lead ?? leadOf(c, RAMSCH);
  const all = worlds(p);
  if (!all.length) return 1;
  return all.filter((w) => !p.after.some((s) => mustGoOver(w[s], lead, c))).length / all.length;
}

/** The same for a card that I might lead later on. */
export function keepsLead(p: RamschPos, c: Card): number {
  const all = worlds(p);
  const lead = leadOf(c, RAMSCH);
  if (!all.length) return 1;
  return all.filter((w) => !p.others.some((s) => mustGoOver(w[s], lead, c))).length / all.length;
}

/**
 * What parting with a card costs when I cannot follow, in points on the sheet: aces and tens least, small cards most, and
 * in each group the cards of a short suit less than those of a long one. Read off 3,800 such positions; only the order matters.
 */
export function throwCost(p: RamschPos, c: Card): number {
  const more = mineOf(p, leadOf(c, RAMSCH)).length - 1;
  const base = isFull(c) ? 3 + 3 * more : isDud(c) ? 11 + 6 * more : 5 + 5 * more;
  return base - 0.6 * lowerOut(p, c).length;
}

/** A small card for later: everything that is still out in its suit is higher, so somebody else has to take it. */
export const isWayOut = (p: RamschPos, c: Card): boolean =>
  !isJack(c) && kin(p, c).length > 0 && lowerOut(p, c).length === 0;

/** A jack that anybody else with a jack has to go over. */
export const isLowJack = (p: RamschPos, c: Card): boolean =>
  isJack(c) && higherOut(p, c).length > 0 && lowerOut(p, c).length === 0;

/** A card that takes a trick in its suit whenever that is led, because nothing higher is out. */
export const isStopper = (p: RamschPos, c: Card): boolean =>
  kin(p, c).length > 0 && higherOut(p, c).length === 0;

/** Cards of mine that may still lose a trick: more higher ones are out than my own winners above them can pull. */
export const losers = (p: RamschPos): Card[] =>
  p.v.hand.filter((c) => {
    const winnersAbove = mineOf(p, leadOf(c, RAMSCH)).filter(
      (x) => down(x, c) < 0 && !higherOut(p, x).length,
    );
    return higherOut(p, c).length > winnersAbove.length;
  });

export const outOfSuit = (p: RamschPos, seat: Seat, l: Lead): boolean => isVoid(p.k, seat, l);
