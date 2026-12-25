/** A table without a clock: the regulars answer at once, and everything that is stored or recorded can be looked at. */
import { expect } from 'vitest';
import { SimpleAi } from '../../src/ai/index.ts';
import type { Ai } from '../../src/ai/types.ts';
import { readSaved, type Saved } from '../../src/app/play/saved.ts';
import { owesAnswer } from '../../src/app/play/state.ts';
import { type Deps, Table } from '../../src/app/play/table.ts';
import { DEFAULTS, type GameRecord } from '../../src/app/progress.ts';
import { type Action, OFFICIAL_RULES, rng, viewOf } from '../../src/engine/index.ts';

export const simple = new SimpleAi();

export interface Rig {
  table: Table;
  games: GameRecord[];
  drills: [string, boolean, number][];
  saved: () => Saved;
  settings: ReturnType<Deps['settings']>;
}

export function rig(
  seed = 1,
  over: Partial<Deps> = {},
  /** What the store holds. */
  stored: unknown = null,
  set: Partial<Rig['settings']> = {},
): Rig {
  const games: GameRecord[] = [];
  const drills: Rig['drills'] = [];
  const settings: Rig['settings'] = {
    ...DEFAULTS.settings,
    strength: 'club',
    auction: 'bid',
    house: OFFICIAL_RULES,
    suitsOnly: false,
    ...set,
  };
  const kept = readSaved(stored);
  let last = kept;
  const table = new Table(
    {
      ai: new SimpleAi(),
      settings: () => settings,
      random: rng(seed),
      pace: () => ({ word: 0, card: 0, trick: 0, sweep: 0 }),
      patience: 400,
      save: (s) => {
        last = JSON.parse(JSON.stringify(s)) as Saved;
      },
      recordGame: (g) => games.push(g),
      recordDrill: (...x) => drills.push(x),
      ...over,
    },
    kept,
  );
  return { table, games, drills, saved: () => last!, settings };
}

/** The rule-of-thumb player with some of its answers replaced. */
export const fakeAi = (replaced: Partial<Ai>): Ai => ({
  bid: (v) => simple.bid(v),
  skat: (v) => simple.skat(v),
  declare: (v) => simple.declare(v),
  push: (v) => simple.push(v),
  kontra: (v) => simple.kontra(v),
  play: (v) => simple.play(v),
  act: (v) => simple.act(v),
  openValues: async () => [],
  dispose() {},
  ...replaced,
});

export const tick = (): Promise<void> => new Promise((r) => setImmediate(r));

export async function until(ok: () => boolean, what = 'the table'): Promise<void> {
  const end = Date.now() + 15_000;
  while (Date.now() < end) {
    if (ok()) return;
    await tick();
  }
  throw new Error(`Waited too long for ${what}.`);
}

/** Until the learner has something to say, to answer or to play, or the deal is over. */
export const ready = (t: Table): Promise<void> =>
  until(() => t.myTurn || t.over || !!t.state.quiz || owesAnswer(t.state), 'my turn');

/** Plays the deal on the table to its end; `choose` may overrule the rule-of-thumb learner. */
export async function playOut(t: Table, choose: (t: Table) => Action | null = () => null): Promise<void> {
  for (let guard = 0; guard < 80; guard++) {
    await ready(t);
    // A question about the trick that has just ended comes before the next card.
    await tick();
    if (t.over) return;
    if (t.state.quiz) {
      if (t.state.quiz.picked === null) t.answer(0);
      t.closeQuiz();
      continue;
    }
    const chosen = choose(t);
    if (!chosen && owesAnswer(t.state)) {
      t.playOn();
      continue;
    }
    expect(t.act(chosen ?? (await simple.act(viewOf(t.state.game!, 0))))).toBeNull();
  }
  throw new Error('The deal does not end.');
}
