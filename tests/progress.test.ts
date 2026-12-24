import { expect, it } from 'vitest';
import { DEFAULTS, markDone, markMissed, merge, progress, recordDrill } from '../src/app/progress.ts';

it('keeps what was learned on both devices', () => {
  const phone = {
    ...DEFAULTS,
    at: 5,
    done: { a: 1, b: 9 },
    drills: { t: { right: 3, total: 4, best: 2, last: 1 } },
  };
  const laptop = {
    ...DEFAULTS,
    at: 7,
    done: { b: 3, c: 2 },
    settings: { ...DEFAULTS.settings, germanLetters: true },
  };
  const m = merge(phone, laptop);
  expect(m.done).toEqual({ a: 1, b: 9, c: 2 });
  expect(m.settings.germanLetters).toBe(true);
  expect(m.drills.t?.total).toBe(4);
});

it('works without a browser store', () => {
  markMissed('x');
  expect(progress().missed.x).toBe(1);
  markDone('x');
  expect(progress().missed.x).toBeUndefined();
  recordDrill('d', true, 3);
  expect(progress().drills.d).toMatchObject({ right: 1, total: 1, best: 3 });
});
