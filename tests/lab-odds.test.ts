import { describe, expect, it } from 'vitest';
import {
  choose,
  dealtAtLeast,
  dealtExactly,
  declarerIsVoid,
  goesRound,
  holdsAtLeast,
  percent,
  skatHolds,
  splitChance,
  splitLabel,
  splits,
} from '../src/content/odds.ts';

const pct = (p: number): number => Math.round(p * 1000) / 10;

/** Reference: walk through every way to place the missing cards and weigh it by the free places. */
function bySeats(missing: number, places: readonly number[], test: (held: number[]) => boolean): number {
  let hit = 0;
  let all = 0;
  const held = places.map(() => 0);
  const go = (left: number, weight: number): void => {
    if (left === 0) {
      all += weight;
      if (test(held)) hit += weight;
      return;
    }
    places.forEach((size, i) => {
      const free = size - held[i]!;
      if (free <= 0) return;
      held[i]!++;
      go(left - 1, weight * free);
      held[i]!--;
    });
  };
  go(missing, 1);
  return hit / all;
}

describe('odds', () => {
  it('counts combinations', () => {
    expect(choose(32, 10)).toBe(64512240);
    expect(choose(22, 2)).toBe(231);
    expect(choose(5, 7)).toBe(0);
  });

  it('splits missing trumps between two opponents (skat known)', () => {
    expect(pct(splitChance(4, 3))).toBe(49.5);
    expect(pct(splitChance(4, 2))).toBe(41.8);
    expect(pct(splitChance(4, 4))).toBe(8.7);
    expect(pct(splitChance(5, 3))).toBe(69.7);
    expect(pct(splitChance(5, 4))).toBe(27.1);
    expect(pct(splitChance(5, 5))).toBe(3.3);
    expect(pct(splitChance(6, 4))).toBe(48.8);
    expect(pct(splitChance(6, 3))).toBe(37.2);
    expect(pct(splitChance(3, 2))).toBe(78.9);
    expect(pct(splitChance(2, 1))).toBe(52.6);
    expect(splitLabel(splits(4)[0]!)).toBe('3-1');
  });

  it('agrees with a card-by-card count, also with uneven hands and an unknown skat', () => {
    for (const [a, b, skat] of [
      [10, 10, 0],
      [7, 6, 0],
      [10, 10, 2],
      [4, 5, 2],
    ] as const) {
      for (let missing = 0; missing <= 6; missing++) {
        const all = splits(missing, [a, b], skat);
        expect(all.reduce((p, s) => p + s.chance, 0)).toBeCloseTo(1, 10);
        for (const s of all) {
          const want = bySeats(
            missing,
            [a, b, skat],
            ([x, y, z]) => Math.max(x!, y!) === s.more && Math.min(x!, y!) === s.fewer && z === s.skat,
          );
          expect(s.chance).toBeCloseTo(want, 10);
        }
      }
    }
  });

  it('knows what the skat may bring', () => {
    expect(pct(skatHolds(7))).toBe(54.5);
    expect([2, 3, 4, 5, 6, 8, 9, 10].map((n) => pct(skatHolds(n)))).toEqual([
      17.7, 26, 33.8, 41.1, 48.1, 60.6, 66.2, 71.4,
    ]);
    expect(skatHolds(7, 2)).toBeCloseTo(choose(7, 2) / 231, 10);
    expect(skatHolds(1, 2)).toBe(0);
  });

  it('says whether a side suit goes round', () => {
    // Ace alone, ace and one more ...
    expect([1, 2, 3, 4, 5].map((n) => pct(goesRound(n, 1)))).toEqual([98.9, 96.7, 91.3, 78.9, 52.6]);
    expect(pct(goesRound(2, 2))).toBe(69.7);
    expect(pct(goesRound(3, 2))).toBe(41.8);
    expect(goesRound(6, 1)).toBe(0);
    // One card of the suit in my own skat is as good as one more in the hand.
    expect(goesRound(2, 1, { gone: 1 })).toBeCloseTo(goesRound(3, 1), 12);
    // Reference count: both hold at least one of five missing cards, two unknown cards in the skat.
    expect(goesRound(2, 1, { skat: 2 })).toBeCloseTo(
      bySeats(5, [10, 10, 2], ([x, y]) => x! >= 1 && y! >= 1),
      10,
    );
  });

  it('answers for defenders and for the deal', () => {
    expect(declarerIsVoid(3)).toBeCloseTo(
      bySeats(4, [10, 12], ([x]) => x === 0),
      10,
    );
    expect(dealtAtLeast(1, 4)).toBeCloseTo(1 - dealtExactly(0, 4), 12);
    expect(holdsAtLeast(0, 5, 10, 32)).toBeCloseTo(1, 12);
    expect(percent(0.4954)).toBe('49.5%');
  });
});
