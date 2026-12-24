/** Exact chances for the few questions a player asks at the table. */
import { isVoid, type Seat, type Suit } from '../engine/index.ts';
import { type Pos, skatHidden } from './read.ts';

/** n over k, small numbers only. */
export function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/**
 * Chance that both opponents of the declarer still hold a card of the suit, so that an ace goes round.
 * Exact as long as nothing is known about the opponents except the number of their cards. Null when I am not
 * the declarer (a declarer's hand is no random hand).
 */
export function goesRound(p: Pos, suit: Suit): number | null {
  if (!p.solo) return null;
  const foes = ([0, 1, 2] as Seat[]).filter((s) => s !== p.me);
  if (foes.some((s) => isVoid(p.k, s, suit))) return 0;
  const [a, b] = foes.map((s) => p.k.cardsLeft[s]) as [number, number];
  const all = a + b + skatHidden(p);
  const m = p.suits[suit].out.length;
  const without = (n: number): number => choose(all - m, n) / choose(all, n);
  return 1 - without(a) - without(b) + without(a + b);
}

/** Chance that the skat holds at least one of n useful cards, seen from a hand of ten. Exact. */
export const skatHolds = (n: number): number => 1 - choose(22 - n, 2) / choose(22, 2);
