/**
 * How likely is the declarer to win with these ten cards? A sum of table entries turned into a probability.
 * In suit games and Grand the entries are log-odds; in Null they are risks, one per suit.
 * The tables (weights.ts) are fitted on simulated deals, see docs/lab.md. lab/eval.h is the same code in C;
 * tests/lab-eval.test.ts compares the two.
 *
 * Built for being called a hundred thousand times while thinking about a bid: bit masks and lookups, no
 * allocation. Use `winLogit` / `estimateWinMask` in loops and `estimateWin` when you have card lists.
 */
import { type Card, pointsOf } from '../engine/cards.ts';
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
  if (game === NULL) {
    // Every suit with a hole carries its own risk and all of them have to be survived.
    const t = open ? O_SUIT : N_SUIT;
    const base = open ? W.openBase : W.nullBase;
    let risk = t[ten & 255]! + t[(ten >>> 8) & 255]! + t[(ten >>> 16) & 255]! + t[ten >>> 24]!;
    risk = (forehand ? risk * base[1]! + base[2]! : risk) + base[0]!;
    return -Math.log(Math.expm1(Math.max(risk, 1e-3)));
  }
  const jacks = ((ten >>> 7) & 1) | ((ten >>> 14) & 2) | ((ten >>> 21) & 4) | ((ten >>> 28) & 8);
  const jackCount = COUNT[jacks]!;
  let lose = 0;
  if (game === GRAND) {
    const b = jackCount <= 1 ? 0 : jackCount - 1;
    let v = G_JACKS[(forehand ? 16 : 0) + jacks]! + G_SKAT[b]! * skatPoints * 0.1;
    let any = 0;
    for (let sh = 0; sh < 32; sh += 8) {
      let m = (ten >>> sh) & 127;
      const k = (skat >>> sh) & 127;
      if (k) m = promote(m, k);
      v += G_SIDE[b * 128 + m]!;
      if (forehand) v += G_SIDE_LEAD[m]!;
      lose += LOSERS[m]!;
      any |= m;
    }
    if (!(any & 64)) v += G_NO_ACE;
    return v + G_LOSS[b * 12 + Math.min(lose, 11)]!;
  }
  const own = (ten >>> (game * 8)) & 127;
  const n = jackCount + COUNT[own]!;
  const b = n <= 4 ? 0 : n >= 9 ? 5 : n - 4;
  let v = TRUMPS[n]! + JACKS[b * 16 + jacks]! + OWN[own]! + SKAT[b]! * skatPoints * 0.1;
  if (forehand) v += LEAD[b]!;
  for (let s = 0; s < 4; s++) {
    if (s === game) continue;
    let m = (ten >>> (s * 8)) & 127;
    const k = (skat >>> (s * 8)) & 127;
    if (k) m = promote(m, k);
    v += SIDE[b * 128 + m]!;
    lose += LOSERS[m]!;
  }
  return v + LOSS[b * 10 + Math.min(lose, 9)]!;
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
  let hand = 0;
  for (let i = 0; i < ten.length; i++) hand |= 1 << ten[i]!;
  let skat = 0;
  if (info.skat) for (let i = 0; i < info.skat.length; i++) skat |= 1 << info.skat[i]!;
  return estimateWinMask(hand, skat, game, info.forehand, info.skatPoints, info.open);
}

/** Chance of 90 points, given the chance of 61. A rough curve from self-play. */
export function schneiderChance(win: number): number {
  const p = Math.min(0.995, Math.max(0.005, win));
  return 1 / (1 + Math.exp(2.6 - 0.9 * Math.log(p / (1 - p))));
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
