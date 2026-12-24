/** How the exercises get harder. No DOM, no storage. */

/** `close`: playable, but something else was better. It neither feeds nor breaks a run. */
export type Outcome = 'right' | 'close' | 'wrong';

/** Right answers in a row before the next step. */
export const STEP_UP = 4;
/** Wrong answers in a row before it gets easier again. */
export const STEP_DOWN = 2;

export interface Climb {
  /** 1 … number of steps */
  step: number;
  /** Right answers in a row on this step. */
  run: number;
  /** Wrong answers in a row. */
  misses: number;
}

export function climb(c: Climb, o: Outcome, steps: number): Climb {
  if (o === 'close') return c;
  if (o === 'right') {
    const run = c.run + 1;
    if (run >= STEP_UP && c.step < steps) return { step: c.step + 1, run: 0, misses: 0 };
    return { ...c, run, misses: 0 };
  }
  const misses = c.misses + 1;
  if (misses >= STEP_DOWN && c.step > 1) return { step: c.step - 1, run: 0, misses: 0 };
  return { ...c, run: 0, misses };
}

/** Whoever comes back starts one step below the highest one they have reached. */
export function firstStep(best: number, steps: number): number {
  const reached = Math.min(steps, 1 + Math.floor(best / STEP_UP));
  return Math.max(1, reached - 1);
}
