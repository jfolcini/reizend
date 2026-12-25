import { describe, expect, it } from 'vitest';
import tells from '../data/lab/bidding-tells.json' with { type: 'json' };
import breakeven from '../data/lab/breakeven.json' with { type: 'json' };
import handcount from '../data/lab/handcount.json' with { type: 'json' };
import hands from '../data/lab/hands.json' with { type: 'json' };
import sayings from '../data/lab/sayings.json' with { type: 'json' };
import seats from '../data/lab/seats.json' with { type: 'json' };
import { saying } from '../src/content/sayings.ts';

const FILES = { tells, breakeven, handcount, hands, sayings, seats };

/** Every number in the tree, with its path. */
function* numbers(x: unknown, path = ''): Generator<[string, number]> {
  if (typeof x === 'number') yield [path, x];
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) yield* numbers(v, `${path}.${k}`);
}

describe('data/lab', () => {
  it('says how every file was made', () => {
    for (const [name, file] of Object.entries(FILES)) {
      expect(file.about.method.length, name).toBeGreaterThan(40);
      expect(file.about.caveat.length, name).toBeGreaterThan(20);
      expect(file.about.date, name).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(file.about.n, name).toBeGreaterThanOrEqual(0);
    }
  });

  it('holds plausible numbers only', () => {
    for (const [name, file] of Object.entries(FILES))
      for (const [path, x] of numbers(file)) {
        expect(Number.isFinite(x), name + path).toBe(true);
        if (/\.(win|first|second|share\w*|pub|tournament\d|listOnly|expected)$/.test(path)) {
          expect(x, name + path).toBeGreaterThanOrEqual(0);
          expect(x, name + path).toBeLessThanOrEqual(1);
        }
        if (path.endsWith('.se')) expect(x, name + path).toBeLessThan(0.12);
      }
  });

  it('shows more wins with more trumps and more aces', () => {
    const cell = (trumps: number, aces: number): number =>
      hands.suit.byTrumpsAndAces.find((c) => c.trumps === trumps && c.aces === aces)!.win;
    for (let t = 4; t <= 6; t++) {
      expect(cell(t + 1, 1)).toBeGreaterThan(cell(t, 1));
      expect(cell(t, 2)).toBeGreaterThan(cell(t, 0));
    }
    const count = handcount.suitFrom.map((c) => c.win);
    expect([...count].sort((a, b) => a - b)).toEqual(count);
  });

  it('computes the break-even chances exactly', () => {
    for (const r of breakeven.rows) {
      const v = r.value;
      // Win p, lose 1 - p: the expected gain over passing is zero at the break-even point.
      expect(v * r.pub - 2 * v * (1 - r.pub)).toBeCloseTo(0, 0);
      const t3 = r.tournament3;
      expect(Math.abs(t3 * (v + 50) - (1 - t3) * (2 * v + 50 + 40))).toBeLessThan(0.3);
      const t4 = r.tournament4;
      expect(Math.abs(t4 * (v + 50) - (1 - t4) * (2 * v + 50 + 30))).toBeLessThan(0.3);
    }
  });

  it('adds up to whole shares', () => {
    const sum = (o: Record<string, number>): number => Object.values(o).reduce((a, b) => a + b, 0);
    for (const s of tells.stops) expect(sum(s.bestSuit)).toBeCloseTo(1, 1);
    expect(seats.seats.reduce((a, s) => a + s.shareOfGames, 0)).toBeCloseTo(1, 2);
    expect(seats.seats.reduce((a, s) => a + s.shareOfLosses, 0)).toBeCloseTo(1, 2);
  });

  it('refers to sayings that exist', () => {
    for (const t of sayings.tests) if (t.saying) expect(saying(t.saying).id).toBe(t.saying);
  });
});
