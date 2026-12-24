/**
 * Reading a position the way a player at the table does. Everything here is derived from the `View` of one
 * seat and from `knowledge(view)`, so the coach cannot give away a card the player has not seen.
 */

import { dealLayouts, drawLayouts, plausibility } from '../ai/layouts.ts';
import {
  type Card,
  type Game,
  GRAND,
  gameValue,
  isFull,
  isTrump,
  isVoid,
  type Knowledge,
  knowledge,
  type Lead,
  leadOf,
  legalCards,
  NULL,
  nextSeat,
  pointsOf,
  R10,
  RA,
  rng,
  type Seat,
  type Suit,
  strength,
  suitOf,
  sumPoints,
  TRUMP,
  trumpOrder,
  type View,
  winningIndex,
} from '../engine/index.ts';
import type { Names } from './types.ts';

/** A card thrown away by somebody who could not follow. */
export interface Discard {
  seat: Seat;
  /** What was led. */
  on: Lead;
  card: Card;
  trick: number;
}

/** One side suit as the player sees it. */
export interface SuitView {
  suit: Suit;
  /** My cards, highest first. */
  mine: Card[];
  /** Cards I cannot place, highest first. */
  out: Card[];
  /** How often the suit has been led. */
  rounds: number;
  /** Who led it first, or null. */
  opener: Seat | null;
  /** Ace and ten have both been played. */
  dead: boolean;
}

export interface Pos {
  v: View;
  k: Knowledge;
  game: Game;
  me: Seat;
  decl: Seat;
  /** The other defender, or null if I am the declarer. */
  partner: Seat | null;
  /** I am the declarer. */
  solo: boolean;
  hand: Card[];
  legal: Card[];
  /** 0 = I lead, 1 = I play second, 2 = I play last. */
  turn: 0 | 1 | 2;
  last: boolean;
  /** What was led in this trick. */
  lead: Lead | null;
  /** I hold the suit that was led and have to follow. */
  mustFollow: boolean;
  /** The card that is winning the trick at the moment, and whose it is. */
  top: Card | null;
  topSeat: Seat | null;
  /** Points on the table. */
  pot: number;
  /** The trick belongs to my side at the moment. */
  ours: boolean;
  /** Opponents and partner who still have to play to this trick. */
  foesAfter: Seat[];
  partnerAfter: boolean;
  /** Tricks still to be played, this one included. */
  left: number;
  /** What my side has to reach: normally 61 for the declarer, 60 for the defenders. */
  target: number;
  /** What the other side has to reach. */
  theirTarget: number;
  /** Points my side has for certain, and what is missing to the target. */
  have: number;
  need: number;
  /** Points the other side has in tricks (for a defender: without the skat, which nobody has seen). */
  theirs: number;
  /** My trumps, strongest first. */
  trumps: Card[];
  /** Unseen trumps, strongest first. */
  trumpsOut: Card[];
  /** Indexed by suit. The trump suit is there too, but empty. */
  suits: [SuitView, SuitView, SuitView, SuitView];
  discards: Discard[];
  /** A number that depends only on the position. It picks wordings and seeds the sampling. */
  salt: number;
  /** What the players are called, if the table told us. */
  names: Names | null;
}

const down =
  (game: Game) =>
  (a: Card, b: Card): number =>
    strength(b, game) - strength(a, game);

export function read(v: View, names: Names | null = null): Pos {
  const k = knowledge(v);
  const { game } = k;
  const me = v.seat;
  const decl = v.declarer ?? me;
  const solo = me === decl;
  const partner = solo ? null : (([0, 1, 2] as Seat[]).find((s) => s !== me && s !== decl) ?? null);
  const legal = v.phase === 'play' ? legalCards(v.hand, v.trick, game) : [];
  const lead = v.trick.length ? leadOf(v.trick[0]!, game) : null;
  const w = v.trick.length ? winningIndex(v.trick, game) : -1;
  const topSeat = k.winning;
  const have = solo ? k.declarerPoints + (k.skatPoints ?? 0) : k.defenderPoints;
  // An announced Schneider, or a bid that only Schneider can cover, moves the line from 61 to 90.
  const high = v.contract !== null && game !== NULL && (v.contract.schneiderAnnounced || overbid(v, solo));
  const target = solo ? (high ? 90 : 61) : high ? 31 : 60;

  const discards: Discard[] = [];
  const rounds = [0, 0, 0, 0, 0];
  const opener: (Seat | null)[] = [null, null, null, null, null];
  const scan = (leader: Seat, cards: readonly Card[], trick: number): void => {
    if (!cards.length) return;
    const on = leadOf(cards[0]!, game);
    rounds[on]!++;
    opener[on] ??= leader;
    cards.forEach((card, i) => {
      const l = leadOf(card, game);
      if (l !== on && l !== TRUMP) discards.push({ seat: ((leader + i) % 3) as Seat, on, card, trick });
    });
  };
  v.tricks.forEach((t, i) => {
    scan(t.leader, t.cards, i);
  });
  scan(v.leader, v.trick, v.tricks.length);

  const played = new Set([...v.tricks.flatMap((t) => t.cards), ...v.trick]);
  const suits = ([0, 1, 2, 3] as Suit[]).map((suit): SuitView => {
    const isSide = game >= 4 || suit !== game;
    return {
      suit,
      mine: isSide ? v.hand.filter((c) => leadOf(c, game) === suit).sort(down(game)) : [],
      out: [...k.suitOut[suit]!].sort(down(game)),
      rounds: rounds[suit]!,
      opener: opener[suit]!,
      dead: isSide && game !== NULL && played.has(suit * 8 + RA) && played.has(suit * 8 + R10),
    };
  }) as Pos['suits'];

  let salt = (v.dealer * 31 + me * 7 + v.tricks.length * 13 + v.trick.length) >>> 0;
  for (const c of [...v.hand, ...v.trick]) salt = Math.imul(salt ^ (c + 1), 0x01000193) >>> 0;

  return {
    v,
    k,
    game,
    me,
    decl,
    partner,
    solo,
    hand: v.hand,
    legal,
    turn: Math.min(2, v.trick.length) as 0 | 1 | 2,
    last: v.trick.length === 2,
    lead,
    mustFollow: lead !== null && v.hand.some((c) => leadOf(c, game) === lead),
    top: w >= 0 ? v.trick[w]! : null,
    topSeat,
    pot: sumPoints(v.trick),
    ours: topSeat !== null && (topSeat === decl) === solo,
    foesAfter: k.playersAfter.filter((s) => solo || s === decl),
    partnerAfter: partner !== null && k.playersAfter.includes(partner),
    left: v.hand.length,
    have,
    target,
    theirTarget: 121 - target,
    need: Math.max(0, target - have),
    theirs: solo ? k.defenderPoints : k.declarerPoints,
    trumps: v.hand.filter((c) => isTrump(c, game)).sort(down(game)),
    trumpsOut: [...k.trumpsOut].sort(down(game)),
    suits,
    discards,
    salt,
    names,
  };
}

/** The declarer knows whether the bid is covered without Schneider. */
function overbid(v: View, solo: boolean): boolean {
  if (!solo || !v.contract || v.phase !== 'play') return false;
  const mine = [...v.hand, ...(v.skat ?? [])];
  const add = (leader: Seat, cards: readonly Card[]): void => {
    cards.forEach((c, i) => {
      if ((leader + i) % 3 === v.seat) mine.push(c);
    });
  };
  for (const t of v.tricks) add(t.leader, t.cards);
  add(v.leader, v.trick);
  return v.skat !== null && gameValue(mine, v.contract).value < v.bid;
}

export const isSuitGame = (p: Pos): boolean => p.game < 4;
export const isGrand = (p: Pos): boolean => p.game === GRAND;
export const isNull = (p: Pos): boolean => p.game === NULL;

/** My cards of one class (side suit or trump), strongest first. */
export const mineOf = (p: Pos, l: Lead): Card[] => (l === TRUMP ? p.trumps : p.suits[l as Suit].mine);
/** Cards of one class I cannot place, strongest first. */
export const outOf = (p: Pos, l: Lead): Card[] => (l === TRUMP ? p.trumpsOut : p.suits[l as Suit].out);
export const sideSuits = (p: Pos): SuitView[] => p.suits.filter((s) => p.game >= 4 || s.suit !== p.game);

/** Unseen cards of the same class that are stronger. */
export function higherOut(p: Pos, c: Card): Card[] {
  const s = strength(c, p.game);
  return outOf(p, leadOf(c, p.game)).filter((x) => strength(x, p.game) > s);
}
/** Nothing unseen in its own class beats this card. (It can still be trumped.) */
export const isBoss = (p: Pos, c: Card): boolean => higherOut(p, c).length === 0;
export const isTrumpCard = (p: Pos, c: Card): boolean => isTrump(c, p.game);

/** Two cards of mine that do the same job: neighbours with nothing unseen between them, worth the same. */
export function sameCard(p: Pos, a: Card, b: Card): boolean {
  if (a === b) return true;
  const { game } = p;
  if (leadOf(a, game) !== leadOf(b, game) || (game !== NULL && pointsOf(a) !== pointsOf(b))) return false;
  const lo = Math.min(strength(a, game), strength(b, game));
  const hi = Math.max(strength(a, game), strength(b, game));
  const between = [...p.k.unseen, ...p.v.trick].some(
    (x) => leadOf(x, game) === leadOf(a, game) && strength(x, game) > lo && strength(x, game) < hi,
  );
  return !between;
}

// ---------------------------------------------------------------------------------------------------------
// What others may hold

const hidden = (p: Pos, seat: Seat): boolean => seat !== p.me && !(p.v.open !== null && seat === p.decl);

/** Known cards of a hand that lies open. */
const openCards = (p: Pos, seat: Seat): readonly Card[] | null =>
  p.v.open !== null && seat === p.decl ? p.v.open : null;

/** May this player, as far as I can tell, hold a card of the class? */
export function mayHold(p: Pos, seat: Seat, l: Lead): boolean {
  const open = openCards(p, seat);
  if (open) return open.some((c) => leadOf(c, p.game) === l);
  return !isVoid(p.k, seat, l) && outOf(p, l).length > 0 && p.k.cardsLeft[seat] > 0;
}

/** Cards in the skat that I cannot see. */
export const skatHidden = (p: Pos): number =>
  p.k.unseen.length -
  ([0, 1, 2] as Seat[]).reduce<number>((n, s) => n + (hidden(p, s) ? p.k.cardsLeft[s] : 0), 0);

/** Must this player hold at least one card of the class, because the others cannot have them all? */
export function mustHold(p: Pos, seat: Seat, l: Lead): boolean {
  const open = openCards(p, seat);
  if (open) return open.some((c) => leadOf(c, p.game) === l);
  const n = outOf(p, l).length;
  if (n === 0 || isVoid(p.k, seat, l)) return false;
  let elsewhere = skatHidden(p);
  for (const s of [0, 1, 2] as Seat[])
    if (s !== seat && hidden(p, s) && !isVoid(p.k, s, l)) elsewhere += p.k.cardsLeft[s];
  return n > elsewhere;
}

/** Can this player, still to act in a trick where `l` was led, beat the card `top`? */
export function canTake(p: Pos, seat: Seat, l: Lead, top: Card): boolean {
  const { game } = p;
  const topTrump = isTrump(top, game);
  const open = openCards(p, seat);
  if (open) {
    const follow = open.filter((c) => leadOf(c, game) === l);
    return (follow.length > 0 ? follow : open).some((c) => beatsTop(p, c, top));
  }
  if (mayHold(p, seat, l) && outOf(p, l).some((c) => beatsTop(p, c, top))) return true;
  if (l === TRUMP || game === NULL || mustHold(p, seat, l) || !mayHold(p, seat, TRUMP)) return false;
  return topTrump ? p.trumpsOut.some((c) => strength(c, game) > strength(top, game)) : true;
}

function beatsTop(p: Pos, c: Card, top: Card): boolean {
  const { game } = p;
  const lc = leadOf(c, game);
  const lt = leadOf(top, game);
  if (lc === lt) return strength(c, game) > strength(top, game);
  return lc === TRUMP;
}

/** The trick after I add `c`: who is on top, and who can still take it away? */
export interface After {
  /** Class that was led. */
  lead: Lead;
  top: Card;
  /** I win the trick as it stands. */
  mine: boolean;
  /** My side is on top. */
  ours: boolean;
  /** An opponent behind me may still take it. */
  foeMay: boolean;
  /** My partner behind me may still take it. */
  friendMay: boolean;
  /** My side gets the trick, whatever is played. */
  sure: boolean;
  /** The other side gets the trick, whatever is played. */
  lost: boolean;
  pot: number;
}

export function after(p: Pos, c: Card): After {
  const lead = p.lead ?? leadOf(c, p.game);
  const mine = p.top === null || beatsTop(p, c, p.top);
  const top = mine ? c : p.top!;
  const ours = mine || p.ours;
  const foeMay = p.foesAfter.some((s) => canTake(p, s, lead, top));
  const friendMay = p.partnerAfter && canTake(p, p.partner!, lead, top);
  return {
    lead,
    top,
    mine,
    ours,
    foeMay,
    friendMay,
    // If a foe can beat the card and my partner sits behind that foe, the trick is open, not lost.
    sure: ours && !foeMay,
    lost: !ours && !friendMay,
    pot: p.pot + pointsOf(c),
  };
}

// ---------------------------------------------------------------------------------------------------------
// Rough chances

/** One way the hidden cards may lie, as bit masks by seat. */
export type World = [number, number, number];

const worldCache = new WeakMap<Pos, World[]>();

/**
 * Layouts that agree with everything seen so far, in proportion to how plausible they are: the same reading of
 * auction, discard and play that the computer player uses (src/ai/layouts.ts).
 */
export function worlds(p: Pos, n = 160): World[] {
  const known = worldCache.get(p);
  if (known) return known;
  const random = rng(p.salt ^ 0x5bd1e995);
  const l = dealLayouts(p.v, p.k, 500, random);
  plausibility(p.v, p.k, l);
  const out: World[] = [];
  for (const { index, share } of drawLayouts(l, n, random)) {
    const w: World = [l.hands[0][index]!, l.hands[1][index]!, l.hands[2][index]!];
    for (let i = Math.max(1, Math.round(share * n)); i > 0; i--) out.push(w);
  }
  worldCache.set(p, out);
  return out;
}

/** Share of plausible layouts in which `test` holds, 0..1. */
export function chance(p: Pos, test: (w: World) => boolean): number {
  const all = worlds(p);
  if (!all.length) return 0;
  let n = 0;
  for (const w of all) if (test(w)) n++;
  return n / all.length;
}

/** Bit mask of all cards of a class. */
export function classMask(p: Pos, l: Lead): number {
  let m = 0;
  if (l === TRUMP) for (const c of trumpOrder(p.game)) m |= 1 << c;
  else for (let r = 0; r < 8; r++) if (leadOf(l * 8 + r, p.game) === l) m |= 1 << (l * 8 + r);
  return m;
}

function higherMask(p: Pos, top: Card): number {
  let m = 0;
  for (const c of outOf(p, leadOf(top, p.game))) if (strength(c, p.game) > strength(top, p.game)) m |= 1 << c;
  if (p.v.open)
    for (const c of p.v.open)
      if (leadOf(c, p.game) === leadOf(top, p.game) && strength(c, p.game) > strength(top, p.game))
        m |= 1 << c;
  return m;
}

/** Could this hand beat `top` in a trick where `l` was led? */
export function handBeats(p: Pos, hand: number, l: Lead, top: Card): boolean {
  if (hand & classMask(p, l)) return leadOf(top, p.game) === l && (hand & higherMask(p, top)) !== 0;
  if (l === TRUMP || p.game === NULL) return false;
  const trumps = hand & classMask(p, TRUMP);
  return isTrump(top, p.game) ? (trumps & higherMask(p, top)) !== 0 : trumps !== 0;
}

/**
 * Rough chance that an opponent behind me can take the trick after I play `c`.
 *
 * A plain count over random layouts is off in a regular way, because nobody plays at random. Checked against the real
 * hands of 570 simulated deals (812 cases for defenders, counted / true):
 * - first round of a suit: 87 / 94% if the card can be beaten in the suit, 57 / 66% for the highest card, and 49 / 81% for
 *   the highest card in a Grand. Declarers empty the suits in which they miss the ace.
 * - later rounds, highest card on top: 73 / 66%. Whoever leads a suit again has seen the declarer follow.
 * - a trump on a side suit: 39 / 18%. The declarer usually still has to follow. Not so in a Grand: 22 / 35%.
 * - trumps led: 86 / 85%, nothing to correct.
 */
export function foeTakes(p: Pos, c: Card): number {
  const a = after(p, c);
  if (!a.foeMay) return 0;
  const x = chance(p, (w) => p.foesAfter.some((s) => handBeats(p, w[s], a.lead, a.top)));
  const plus = (more: number): number => x + more * (1 - x);
  if (p.solo) return plus(p.lead !== null && !p.mustFollow ? 0.1 : 0);
  if (a.lead === TRUMP) return x;
  if (isTrumpCard(p, a.top)) return isGrand(p) ? plus(0.2) : x ** 2.5;
  if (!isBoss(p, a.top)) return plus(0.5);
  // The trick on the table counts as a round already.
  if (p.suits[a.lead as Suit].rounds > (p.turn > 0 ? 1 : 0)) return isGrand(p) ? plus(0.2) : x ** 1.5;
  return plus(isGrand(p) ? 0.5 : 0.22);
}

/** Rough chance that `seat` has no card of the class. */
export const voidChance = (p: Pos, seat: Seat, l: Lead): number =>
  chance(p, (w) => (w[seat] & classMask(p, l)) === 0);

/** Seat that acts right after `seat` round the table. */
export const following = nextSeat;

/** My aces and tens among these cards, dearest first. */
export const fullsIn = (cards: readonly Card[]): Card[] =>
  cards.filter(isFull).sort((a, b) => pointsOf(b) - pointsOf(a));

export const cheapest = (cards: readonly Card[]): number => Math.min(...cards.map(pointsOf));
export const sameSuit = (a: Card, b: Card): boolean => suitOf(a) === suitOf(b);
