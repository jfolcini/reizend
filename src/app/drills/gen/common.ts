/** Shared tools of the question generators. Everything in gen/ is pure: same seed and step, same question. */
import { rng } from '../../../engine/game.ts';
import { GAME_NAME_DE, type Game, GRAND, NULL, RAMSCH, SUIT_NAME } from '../../../engine/index.ts';

export type Random = () => number;

/** A stream of random numbers of its own for every drill and seed. */
export function stream(drill: string, seed: number): Random {
  let h = 2166136261;
  for (const ch of `${drill}/${seed}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return rng(h >>> 0);
}

/** Whole number from `lo` to `hi`, both included. */
export const int = (r: Random, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1));
export const chance = (r: Random, p: number): boolean => r() < p;
export const pick = <X>(r: Random, a: readonly X[]): X => a[Math.floor(r() * a.length)]!;

export function mixed<X>(r: Random, a: readonly X[]): X[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface ChoiceOptions {
  /** How many numbers to offer. */
  n?: number;
  /** Results of typical mistakes. They are offered before anything else. */
  likely?: readonly number[];
  min?: number;
  max?: number;
  /** Offer only these numbers, e.g. the legal bids. */
  only?: readonly number[];
}

/**
 * Different numbers in ascending order with `right` among them. Its place in the row is random, so that the
 * middle is no better a guess than the ends.
 */
export function numberChoices(right: number, r: Random, o: ChoiceOptions = {}): number[] {
  const { n = 6, likely = [], min = 0, max = 120, only } = o;
  const allowed = (x: number): boolean => x !== right && x >= min && x <= max && (!only || only.includes(x));
  const mistakes = mixed(r, [...new Set(likely)].filter(allowed));
  const near = (
    only ? [...only] : [1, 2, 3, 4, 10, 5, 6, 7, 8, 9, 11, 12].flatMap((d) => [right - d, right + d])
  )
    .filter((x) => allowed(x) && !mistakes.includes(x))
    .sort((a, b) => (only ? Math.abs(a - right) - Math.abs(b - right) : 0));
  const pool = [...mistakes, ...near];
  const below = pool.filter((x) => x < right);
  const above = pool.filter((x) => x > right);
  const lo = Math.max(0, n - 1 - above.length);
  const hi = Math.min(n - 1, below.length);
  const k = int(r, Math.min(lo, hi), hi);
  return [...below.slice(0, k), right, ...above.slice(0, n - 1 - k)].sort((a, b) => a - b);
}

/**
 * Six sums to choose from: the right one, one or two results of typical mistakes, and next to each of them the
 * same near miss. Every cluster looks alike and the right one sits anywhere in the row, so only counting helps.
 */
export function sumChoices(
  right: number,
  r: Random,
  mistakes: readonly number[],
  min = 0,
  max = 120,
): number[] {
  const ok = (x: number): boolean => x >= min && x <= max;
  const far = [...new Set(mistakes)].filter((x) => ok(x) && Math.abs(x - right) > 3);
  for (let tries = 0; tries < 60; tries++) {
    const count = tries < 30 ? 3 : 2;
    const rank = int(r, 0, count - 1);
    const below = mixed(
      r,
      far.filter((x) => x < right),
    ).slice(0, rank);
    const above = mixed(
      r,
      far.filter((x) => x > right),
    ).slice(0, count - 1 - rank);
    if (below.length + above.length < count - 1) continue;
    const width = 6 / count;
    const shift = int(r, 0, width - 1);
    const out = new Set(
      [...below, right, ...above].flatMap((c) => Array.from({ length: width }, (_, i) => c - shift + i)),
    );
    if (out.size === 6 && [...out].every(ok)) return [...out].sort((x, y) => x - y);
  }
  return numberChoices(right, r, { min, max });
}

const WORDS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
/** Small numbers as words, the rest as digits. */
export const word = (n: number): string => WORDS[n] ?? String(n);
/** The game in a sentence: "hearts", "Grand", "Null". */
export const gameWord = (g: Game): string =>
  g === GRAND ? 'Grand' : g === NULL ? 'Null' : g === RAMSCH ? 'Ramsch' : SUIT_NAME[g]!;
/** The same in German: "Herz", "Grand", "Null". */
export const gameWordDe = (g: Game): string => GAME_NAME_DE[g]!;
/** The same for a game with its price: from 46 on, Null is played with open cards. */
export const playedAs = (g: { game: Game; value: number }): string =>
  g.game === NULL && g.value >= 46 ? 'open Null' : gameWord(g.game);
export const playedAsDe = (g: { game: Game; value: number }): string =>
  g.game === NULL && g.value >= 46 ? 'Null ouvert' : gameWordDe(g.game);
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${word(n)} ${n === 1 ? one : many}`;

/** "a", "a and b", "a, b and c" */
export function list(items: readonly string[], joint: 'and' | 'or' = 'and'): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${joint} ${items.at(-1)}`;
}
