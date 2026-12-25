/**
 * How likely is the declarer to win with these ten cards? A sum of table entries turned into a probability.
 * In suit games and Grand the entries are log-odds; in Null they are risks, one per suit.
 * The tables (weights.ts) are fitted on simulated deals, see docs/lab.md. lab/eval.h is the same code in C;
 * tests/lab-eval.test.ts compares the two.
 *
 * Built for being called a hundred thousand times while thinking about a bid: bit masks and lookups, no
 * allocation. Use `winLogit` / `estimateWinMask` in loops and `estimateWin` when you have card lists.
 */
import { type Card, pointsOf, toMask } from '../engine/cards.ts';
import { type Game, GRAND, NULL } from '../engine/rules.ts';
import { WEIGHTS as W } from './weights.ts';

export interface EvalInfo {
  /** Does the declarer lead to the first trick? */
  forehand: boolean;
  /** Card points lying in the skat. For a hand game, where nobody has looked: 2/22 of the points you do not hold. */
  skatPoints: number;
  /** The two cards put away, if known. Sharper: a king is a second-best card once the ten lies in the skat. */
  skat?: readonly Card[];
  /** Null only: played with open cards (ouvert). */
  open?: boolean;
}

/**
 * Side suits are looked up by pattern: which of A 10 K Q are held, and how many of 7 8 9.
 * PATTERN[7-bit set of 7 8 9 Q K 10 A] = (A 10 K Q bits) * 4 + number of duds.
 */
const bits = (m: number): number => {
  let n = 0;
  for (let x = m; x; x &= x - 1) n++;
  return n;
};
export const PATTERN = Uint8Array.from({ length: 128 }, (_, m) => (m >> 3) * 4 + bits(m & 7));

/** Side cards that somebody else's higher card of the suit can take. */
const LOSERS = Uint8Array.from({ length: 128 }, (_, m) => {
  let top = 0;
  for (let r = 6; r >= 0 && (m >> r) & 1; r--) top++;
  return bits(m) - top;
});
const COUNT = Uint8Array.from({ length: 128 }, (_, m) => bits(m));

const spread = (rows: readonly (readonly number[])[]): Float64Array =>
  Float64Array.from({ length: rows.length * 128 }, (_, i) => rows[i >> 7]![PATTERN[i & 127]!]!);
const flat = (rows: readonly (readonly number[])[]): Float64Array => Float64Array.from(rows.flat());

const TRUMPS = Float64Array.from(W.trumps);
const JACKS = flat(W.jacks);
const OWN = spread([W.own]);
const SIDE = spread(W.side);
const LOSS = flat(W.losers);
const LEAD = Float64Array.from(W.lead);
const SKAT = Float64Array.from(W.skat);
const G_JACKS = flat(W.grandJacks);
const G_SIDE = spread(W.grandSide);
const G_SIDE_LEAD = spread([W.grandSideLead]);
const G_LOSS = flat(W.grandLosers);
const G_SKAT = Float64Array.from(W.grandSkat);
const G_NO_ACE = W.grandNoAce[0]!;
const N_SUIT = Float64Array.from(W.nullSuit);
const O_SUIT = Float64Array.from(W.openSuit);

/** Cards in the skat are out of the game, so everything below them moves up one step. */
function promote(hand: number, skat: number): number {
  let h = hand;
  let k = skat;
  while (k) {
    const below = (1 << (31 - Math.clz32(k))) - 1;
    h = (h & ~below) | ((h & below) << 1);
    k = (k & below) << 1;
  }
  return h & 127;
}

/** The four jacks of a hand as a number from 0 to 15, clubs highest. */
const jacksOf = (hand: number): number =>
  ((hand >>> 7) & 1) | ((hand >>> 14) & 2) | ((hand >>> 21) & 4) | ((hand >>> 28) & 8);

/** The cards of one suit without the jack, as they count once the skat is out of the game. */
function sideSuit(ten: number, skat: number, suit: number): number {
  const m = (ten >>> (8 * suit)) & 127;
  const k = (skat >>> (8 * suit)) & 127;
  return k ? promote(m, k) : m;
}

/** Every suit with a hole carries its own risk, and all of them have to be survived. */
function nullLogit(ten: number, forehand: boolean, open: boolean): number {
  const t = open ? O_SUIT : N_SUIT;
  const base = open ? W.openBase : W.nullBase;
  const suits = t[ten & 255]! + t[(ten >>> 8) & 255]! + t[(ten >>> 16) & 255]! + t[ten >>> 24]!;
  const risk = (forehand ? suits * base[1]! + base[2]! : suits) + base[0]!;
  return -Math.log(Math.expm1(Math.max(risk, 1e-3)));
}

function grandLogit(ten: number, skat: number, forehand: boolean, skatPoints: number): number {
  const jacks = jacksOf(ten);
  const count = COUNT[jacks]!;
  const b = count <= 1 ? 0 : count - 1;
  let v = G_JACKS[(forehand ? 16 : 0) + jacks]! + G_SKAT[b]! * skatPoints * 0.1;
  let lose = 0;
  let any = 0;
  for (let s = 0; s < 4; s++) {
    const m = sideSuit(ten, skat, s);
    v += G_SIDE[b * 128 + m]!;
    if (forehand) v += G_SIDE_LEAD[m]!;
    lose += LOSERS[m]!;
    any |= m;
  }
  if (!(any & 64)) v += G_NO_ACE;
  return v + G_LOSS[b * 12 + Math.min(lose, 11)]!;
}

function suitLogit(ten: number, skat: number, game: number, forehand: boolean, skatPoints: number): number {
  const jacks = jacksOf(ten);
  const own = (ten >>> (game * 8)) & 127;
  const n = COUNT[jacks]! + COUNT[own]!;
  const b = n <= 4 ? 0 : n >= 9 ? 5 : n - 4;
  let v = TRUMPS[n]! + JACKS[b * 16 + jacks]! + OWN[own]! + SKAT[b]! * skatPoints * 0.1;
  if (forehand) v += LEAD[b]!;
  let lose = 0;
  for (let s = 0; s < 4; s++) {
    if (s === game) continue;
    const m = sideSuit(ten, skat, s);
    v += SIDE[b * 128 + m]!;
    lose += LOSERS[m]!;
  }
  return v + LOSS[b * 10 + Math.min(lose, 9)]!;
}

/**
 * Log-odds that the declarer wins. `ten` and `skat` are card masks (`toMask`); pass skat = 0 if it is unknown and
 * give its points in `skatPoints`.
 */
export function winLogit(
  ten: number,
  skat: number,
  game: Game,
  forehand: boolean,
  skatPoints: number,
  open = false,
): number {
  if (game === NULL) return nullLogit(ten, forehand, open);
  if (game === GRAND) return grandLogit(ten, skat, forehand, skatPoints);
  return suitLogit(ten, skat, game, forehand, skatPoints);
}

/** The same as a probability. */
export const estimateWinMask = (
  ten: number,
  skat: number,
  game: Game,
  forehand: boolean,
  skatPoints: number,
  open = false,
): number => 1 / (1 + Math.exp(-winLogit(ten, skat, game, forehand, skatPoints, open)));

/** Chance (0..1) that the declarer wins `game` with these ten cards after putting two away. */
export function estimateWin(ten: readonly Card[], game: Game, info: EvalInfo): number {
  const skat = info.skat ? toMask(info.skat) : 0;
  return estimateWinMask(toMask(ten), skat, game, info.forehand, info.skatPoints, info.open);
}

/** Convenience for callers that know the discard: fills in points and skat. */
export function estimateWinAfterDiscard(
  ten: readonly Card[],
  skat: readonly Card[],
  game: Game,
  forehand: boolean,
  open = false,
): number {
  let pts = 0;
  for (const c of skat) pts += pointsOf(c);
  return estimateWin(ten, game, { forehand, skatPoints: pts, skat, open });
}

/** Number of trumps of a game in a card mask; handy next to `winLogit`. */
export function trumpCount(hand: number, game: Game): number {
  if (game === NULL) return 0;
  const jacks = ((hand >>> 7) & 1) + ((hand >>> 15) & 1) + ((hand >>> 23) & 1) + (hand >>> 31);
  return game === GRAND ? jacks : jacks + COUNT[(hand >>> (game * 8)) & 127]!;
}
