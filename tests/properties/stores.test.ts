/**
 * The small stores of the trainer: a run of mixed puzzles and the last answer. Whatever lies there, the screens get something
 * whole or nothing at all.
 */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readKept } from '../../src/app/scenario.tsx';
import type { Answer } from '../../src/app/scenario-judge.ts';
import { type Run, readRun, type Verdict } from '../../src/app/train-select.ts';
import type { Game } from '../../src/engine/index.ts';
import { forAll } from './property.ts';

const verdict = fc.constantFrom<Verdict[]>('best', 'fine', 'bad');
const run: fc.Arbitrary<Run> = fc
  .array(fc.string(), { minLength: 1, maxLength: 10 })
  .chain((ids) => fc.array(verdict, { maxLength: ids.length }).map((results) => ({ ids, results })));
/** Anything, something that looks like a run, and a run with one thing too many. */
const almost: fc.Arbitrary<unknown> = fc.oneof(
  fc.jsonValue(),
  fc.record({ ids: fc.jsonValue(), results: fc.jsonValue() }, { requiredKeys: [] }),
  fc.tuple(run, fc.jsonValue()).map(([r, x]) => ({ ...r, results: [...r.results, x] })),
);

const card = fc.integer({ min: 0, max: 31 });
const answer: fc.Arbitrary<Answer> = fc.oneof(
  card.map((c): Answer => ({ kind: 'play', card: c })),
  fc
    .tuple(card, card, fc.option(fc.integer({ min: 0, max: 6 })))
    .map(([a, b, game]): Answer => ({ kind: 'discard', cards: [a, b], game: game as Game | null })),
  fc.string().map((pick): Answer => ({ kind: 'say', pick })),
);
const stored = (x: unknown): unknown => JSON.parse(JSON.stringify(x));

describe('a run of mixed puzzles', () => {
  forAll('comes back as it was', [run], (r) => {
    expect(readRun(stored(r))).toEqual(r);
  });

  forAll(
    'is whole or not there, whatever has been stored',
    [almost],
    (x) => {
      const r = readRun(x);
      if (r === null) return true;
      expect(r.ids.length).toBeGreaterThan(0);
      expect(r.results.length).toBeLessThanOrEqual(r.ids.length);
      return (
        r.ids.every((id) => typeof id === 'string') && r.results.every((v) => /^(best|fine|bad)$/.test(v))
      );
    },
    { runs: 300 },
  );
});

describe('the last answer', () => {
  forAll(
    'comes back as it was, without anything that does not belong to it',
    [fc.string(), answer, fc.jsonValue()],
    (id, a, more) => {
      expect(readKept(stored({ id, answer: { ...a, more }, more }))).toEqual({ id, answer: a });
    },
  );

  forAll('is read without a complaint, whatever has been stored', [fc.jsonValue()], (x) => {
    expect(() => readKept(x)).not.toThrow();
  });

  it('is nothing if it is not an answer', () => {
    for (const x of [
      null,
      7,
      [],
      { id: 'x' },
      { id: 3, answer: { kind: 'say', pick: 'yes' } },
      { id: 'x', answer: { kind: 'play', card: 32 } },
      { id: 'x', answer: { kind: 'discard', cards: [1], game: null } },
      { id: 'x', answer: { kind: 'discard', cards: [1, 2], game: 7 } },
      { id: 'x', answer: { kind: 'say' } },
      { id: 'x', answer: { kind: 'sing', pick: 'yes' } },
    ])
      expect(readKept(x), JSON.stringify(x)).toBeNull();
  });
});
