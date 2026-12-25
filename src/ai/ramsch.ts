/**
 * Ramsch by rule of thumb, the way a beginner plays it: always stay under the trick, and throw away what is high. That
 * is not wrong, but it spends the sevens early, takes tricks with the wrong card, and never looks at who is ahead.
 */
import {
  type Card,
  isJack,
  legalCards,
  onlyJacks,
  type Pair,
  pointsOf,
  RAMSCH,
  strength,
  suitOf,
  type View,
  winningIndex,
} from '../engine/index.ts';
import type { PlayAdvice, PushAdvice } from './types.ts';

/** The higher, the better. Only the order means anything. */
function thumbScore(v: View, c: Card): number {
  const height = isJack(c) ? 8 + suitOf(c) : strength(c, RAMSCH);
  if (v.trick.length === 0) return -height - pointsOf(c);
  const takes = winningIndex([...v.trick, c], RAMSCH) === v.trick.length;
  return takes ? -40 - height : pointsOf(c) + height;
}

export function simpleRamsch(v: View): PlayAdvice {
  const options = legalCards(v.hand, v.trick, RAMSCH)
    .map((card) => ({ card, win: 2 / 3, points: 40, score: thumbScore(v, card) }))
    .sort((a, b) => b.score - a.score);
  return { options, samples: 0 };
}

/** Hands on the two highest plain cards. */
export function simplePush(v: View): PushAdvice {
  if (v.hand.length < 12) return { look: true, options: [] };
  const [a, b] = v.hand
    .filter((c) => !isJack(c))
    .sort((x, y) => strength(y, RAMSCH) - strength(x, RAMSCH) || x - y);
  const cards: Pair = [a!, b!];
  return { look: true, options: [{ cards, win: 2 / 3, expected: -15 }] };
}

export const isRamsch = (v: View): boolean =>
  v.contract !== null && onlyJacks(v.contract.game) && v.declarer === null;
