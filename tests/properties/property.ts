/**
 * A property is one sentence that is true for every value. The seed is fixed, so that a push is judged by the same values
 * everywhere; the weekly run takes fresh ones and many more of them. Every failure is shrunk to a small example and
 * says how to repeat it.
 *
 *   PROPERTY_TIMES=20   twenty times as many values, with a fresh seed; 0.3 is enough to notice a mutant
 *   PROPERTY_SEED=7     this seed
 *   PROPERTY_PATH=3:1   straight to one example; seed and path are printed with every failure
 */
import * as fc from 'fast-check';
import { expect, it } from 'vitest';

declare module 'vitest' {
  interface TaskMeta {
    /** Values tried by a property. Shows up in the JSON report. */
    runs?: number;
  }
}

const env = process.env;
const TIMES = Number(env['PROPERTY_TIMES'] ?? 1);
const SEED = env['PROPERTY_SEED'] ? Number(env['PROPERTY_SEED']) : TIMES > 1 ? Date.now() % 2 ** 31 : 32;
/** Values per property, unless it says otherwise. */
const RUNS = 100;

type Arbitraries<Ts extends unknown[]> = { [K in keyof Ts]: fc.Arbitrary<Ts[K]> };

export interface Extent<Ts> {
  /** How many values are tried in a normal run. */
  runs?: number;
  /** Values that are always tried first. Most of them have once broken something. */
  examples?: Ts[];
}

/** Declares a test: `holds` does not complain, and does not say `false`, for any of the values. */
export function forAll<Ts extends [unknown, ...unknown[]]>(
  sentence: string,
  arbitraries: [...Arbitraries<Ts>],
  holds: (...values: Ts) => unknown,
  { runs = RUNS, examples = [] }: Extent<Ts> = {},
): void {
  const numRuns = Math.ceil(runs * TIMES) + examples.length;
  it(sentence, { timeout: 60_000 * Math.max(1, TIMES), meta: { runs: numRuns } }, async ({ task }) => {
    // What fast-check adds as a last argument is not for the property.
    const predicate = async (...values: [...Ts, fc.PredicateExecutionContext]): Promise<boolean> =>
      (await holds(...(values.slice(0, -1) as Ts))) !== false;
    const property = fc.property<Ts>(...([...arbitraries, predicate] as Parameters<typeof fc.property<Ts>>));
    let failed: { seed: number; path: string } | null = null;
    const note: fc.Plugin<Ts> = () => ({
      onAllRunsComplete: (d) => {
        if (d.failed && d.counterexamplePath) failed = { seed: d.seed, path: d.counterexamplePath };
      },
    });
    const path = env['PROPERTY_PATH'];
    try {
      await fc.assert(property, {
        seed: SEED,
        numRuns,
        examples,
        plugins: [note],
        ...(path ? { path, endOnFailure: true } : {}),
      });
    } catch (e) {
      if (e instanceof Error && failed) e.message += `\n\nAgain: ${again(failed, task.file.name, sentence)}`;
      throw e;
    }
    // Not every property complains with "expect": some just say no.
    expect(failed).toBeNull();
  });
}

/** The same where there are only a few values: all of them, every time. */
export function forEvery<T>(sentence: string, all: readonly T[], holds: (value: T) => unknown): void {
  it(sentence, { meta: { runs: all.length } }, () => {
    for (const value of all)
      try {
        if (holds(value) === false) throw new Error('It is not.');
      } catch (e) {
        if (e instanceof Error) e.message = `Not true for ${fc.stringify(value)}: ${e.message}`;
        throw e;
      }
    expect(all).not.toHaveLength(0);
  });
}

/** Vitest reads the name as a pattern, and the shell has its own ideas about quotes: a dot stands for all of these. */
const again = (at: { seed: number; path: string }, file: string, sentence: string): string =>
  `PROPERTY_SEED=${at.seed} PROPERTY_PATH=${at.path} npx vitest run ${file} -t "${sentence.replace(/[^\w ,-]/g, '.')}"`;

/** Gives a value the words it has in a failure message. Nobody else sees them, `toEqual` included. */
export const shown = <T extends object>(value: T, words: (value: T) => string): T =>
  Object.defineProperty(value, fc.toStringMethod, { value: () => words(value) });
