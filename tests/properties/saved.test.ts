/** The table as a browser keeps it (src/app/play/saved.ts): written a moment ago, or damaged. */
import * as fc from 'fast-check';
import { describe, expect } from 'vitest';
import { readSaved, type Saved } from '../../src/app/play/saved.ts';
import { replayLog, totals } from '../../src/app/play/state.ts';
import { type GameState, toAct } from '../../src/engine/index.ts';
import { playOut, rig } from '../helpers/table-rig.ts';
import { damaged } from './arbitraries.ts';
import { HOUSES } from './learner.ts';
import { forAll } from './property.ts';

/** Everything that is stored while one deal is played under each combination of house rules. */
async function whilePlaying(): Promise<Saved[]> {
  const kept: Saved[] = [];
  for (const [i, house] of HOUSES.entries()) {
    const save = (s: Saved): void => void kept.push(JSON.parse(JSON.stringify(s)) as Saved);
    const { table } = rig(i, { save }, null, { house, auction: i % 2 ? 'skip' : 'bid' });
    table.setPrefs({ wish: i % 3 ? 'any' : 'ramsch', test: i % 2 > 0 });
    await table.next();
    await playOut(table);
  }
  return kept;
}
const STORED = await whilePlaying();
const stored = fc.constantFrom(...STORED);

/** All 32 cards are there, and somebody is to act unless it is over. */
function isSound(g: GameState): void {
  const cards = [...g.hands.flat(), ...g.skat, ...g.trick, ...g.tricks.flatMap((t) => t.cards)];
  expect(new Set(cards).size).toBe(32);
  expect(toAct(g) === null).toBe(g.phase === 'done');
}

describe('a stored table', () => {
  forAll('is read exactly as it was written', [stored], (s) => {
    expect(readSaved(structuredClone(s))).toEqual(s);
  });

  forAll(
    'can be opened however it has been damaged, and a deal that is still there can be played to its end',
    [damaged(stored)],
    async (x) => {
      const saved = readSaved(x);
      if (!saved) return;
      expect(readSaved(JSON.parse(JSON.stringify(saved))), 'nothing is left to repair').toEqual(saved);
      if (saved.deal) isSound(replayLog(saved.deal.base, saved.deal.log));
      const { table } = rig(1, {}, saved);
      table.wake();
      if (table.state.deal) await playOut(table);
      for (const t of totals(table.state.sheet)) expect(Number.isFinite(t.plain + t.tournament)).toBe(true);
    },
    { runs: 150 },
  );

  forAll('is no table at all if it is something else', [fc.jsonValue()], (x) => {
    const saved = readSaved(x);
    if (saved) expect(x).toMatchObject({ v: 1 });
  });
});
