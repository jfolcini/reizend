/** Picks the puzzles of a "mixed set" and keeps a run that is under way. */

import { LEVELS } from '../content/levels.ts';
import { rng, shuffled } from '../engine/game.ts';
import { type Content, currentLevel } from './learn-next.ts';
import type { Progress } from './progress.ts';

export const MIXED_SIZE = 10;

/**
 * Missed puzzles first, then two new ones for every one solved long ago, all from the levels reached so far.
 * Puzzles from higher levels appear only if the learner has already met them.
 */
export function mixedTen(p: Progress, c: Content, seed: number, size = MIXED_SIZE): string[] {
  const reached = currentLevel(p, c).n;
  const n = (id: string): number => LEVELS.find((l) => l.id === id)!.n;
  const met = (id: string): boolean => Object.hasOwn(p.done, id) || Object.hasOwn(p.missed, id);
  const pool = c.scenarios.filter((s) => n(s.level) <= reached || met(s.id));
  const random = rng(seed);
  const mix = (ids: string[]): string[] =>
    shuffled(
      ids.map((_, i) => i),
      random,
    ).map((i) => ids[i]!);
  const missed = mix(pool.filter((s) => p.missed[s.id]).map((s) => s.id));
  const fresh = mix(pool.filter((s) => !p.missed[s.id] && !p.done[s.id]).map((s) => s.id));
  const old = pool
    .filter((s) => !p.missed[s.id] && p.done[s.id])
    .sort((a, b) => p.done[a.id]! - p.done[b.id]!)
    .map((s) => s.id);
  const out = missed.slice(0, size);
  for (let i = 0; out.length < size && (fresh.length || old.length); i++) {
    const from = (i % 3 < 2 && fresh.length) || !old.length ? fresh : old;
    out.push(from.shift()!);
  }
  return out;
}

export type Verdict = 'best' | 'fine' | 'bad';

export interface Run {
  ids: string[];
  /** One verdict per answered puzzle; the next one to solve is ids[results.length]. */
  results: Verdict[];
}

const KEY = 'reizend.mixed';
let current: Run | null | undefined;

/** The run under way, if any. Survives leaving the screen and reloading the page. */
export function loadRun(known: (id: string) => boolean): Run | null {
  if (current === undefined) {
    current = null;
    try {
      const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Run | null;
      if (r && Array.isArray(r.ids) && Array.isArray(r.results)) current = r;
    } catch {
      /* no store: a run lives as long as the page */
    }
  }
  // Puzzles may have been renamed or removed since.
  if (current && (!current.ids.length || !current.ids.every(known))) current = null;
  return current;
}

/** For links that promise a new ten. A finished run is only kept to come back to its result. */
export const startOver = (): void => saveRun(null);

export function saveRun(r: Run | null): void {
  current = r;
  try {
    if (r) localStorage.setItem(KEY, JSON.stringify(r));
    else localStorage.removeItem(KEY);
  } catch {
    /* see above */
  }
}
