/**
 * Whole deals at the real table (src/app/play/table.ts), under every combination of house rules. Renate and Jupp answer at
 * once, and the learner does whatever comes to mind. What happens when somebody is slow is in table.test.ts.
 */
import * as fc from 'fast-check';
import { describe, expect } from 'vitest';
import { readSaved } from '../../src/app/play/saved.ts';
import { owesAnswer, rowScores } from '../../src/app/play/state.ts';
import type { Table } from '../../src/app/play/table.ts';
import type { GameState } from '../../src/engine/index.ts';
import { type Rig, ready, rig, until } from '../helpers/table-rig.ts';
import { houseRules, SEATS } from './arbitraries.ts';
import { act, choice, takeBack } from './learner.ts';
import { pencil } from './pencil.ts';
import { forAll } from './property.ts';

const plans = fc.record(
  {
    seed: fc.integer({ min: 1, max: 99_999 }),
    house: houseRules(),
    auction: fc.constantFrom('bid', 'bid', 'skip'),
    /** What the learner does, one number for every decision. */
    story: fc.array(fc.nat({ max: 999 }), { minLength: 1, maxLength: 16, size: 'max' }),
  },
  { noNullPrototype: true },
);
type Plan = typeof plans extends fc.Arbitrary<infer P> ? P : never;

/** What the learner does next. Nothing any more once the deal is over. */
async function goOn(table: Table, story: readonly number[]): Promise<void> {
  const { deal, game } = table.state;
  const n = story[deal!.moves.length % story.length]!;
  if (!owesAnswer(table.state)) act(table, choice(game!, n));
  else if (n % 2) act(table, { type: 're' });
  else table.playOn();
  await ready(table);
}

/** Deals, and waits for the learner's first decision. */
async function sitDown({ seed, house, auction }: Plan, save?: (table: Table, saved: string) => void) {
  const at: Rig = rig(seed, save ? { save: (s) => save(at.table, JSON.stringify(s)) } : {}, null, {
    house,
    auction,
  });
  await at.table.next({ seed });
  await ready(at.table);
  return at;
}

describe('a deal at the table', () => {
  forAll(
    'comes to its end, and the sheet says what somebody with pencil and paper would have written',
    [plans],
    async (plan) => {
      const { table, games } = await sitDown(plan);
      while (!table.over) await goOn(table, plan.story);
      await until(() => games.length > 0, 'the history');
      const { deal, game, sheet } = table.state;
      const { base, log } = deal!;
      const scores = pencil(base.dealt, base.dealer, log);
      expect(sheet.map(rowScores)).toEqual([scores]);

      // At a tournament nothing is doubled, and there is a bonus for the declarer or for those who have beaten them.
      const { declarer } = game!;
      const doubled = 2 ** log.filter((a) => a.type === 'kontra' || a.type === 're').length;
      const lost = declarer !== null && scores[declarer] < 0;
      const official = SEATS.map((s) => {
        if (declarer === null) return 0;
        if (s !== declarer) return lost ? 40 : 0;
        return scores[s] / doubled + (lost ? -50 : 50);
      });
      const pub = game!.ramsch || doubled > 1 ? { pub: scores } : {};
      expect(games).toMatchObject([{ seed: plan.seed, declarer, scores: official, ...pub }]);
    },
    { runs: 60 },
  );

  const everyPosition = async (plan: Plan): Promise<void> => {
    const kept: { saved: string; game: GameState | null }[] = [];
    const { table } = await sitDown(plan, (t, saved) => kept.push({ saved, game: t.state.game }));
    while (!table.over) await goOn(table, plan.story);
    expect(kept.length).toBeGreaterThanOrEqual(table.state.deal!.log.length);
    for (const { saved, game } of kept) {
      const again = rig(1, {}, readSaved(JSON.parse(saved))).table;
      expect(again.state.game).toEqual(game);
      expect(JSON.stringify(again.snapshot())).toBe(saved);
    }
  };
  forAll('can be left and found again in every position on the way', [plans], everyPosition, { runs: 30 });

  forAll(
    'goes on in the same way when something is taken back and done again',
    [plans, fc.uniqueArray(fc.nat({ max: 14 }), { minLength: 1, maxLength: 5 })],
    async (plan, places) => {
      const { table } = await sitDown(plan);
      while (!table.over) {
        const at = table.state.deal!.moves.length;
        await goOn(table, plan.story);
        const { game } = table.state;
        if (!places.includes(at) || table.state.deal!.moves.length === at) continue;
        takeBack(table);
        await ready(table);
        await goOn(table, plan.story);
        expect(table.state.game).toEqual(game);
      }
    },
    { runs: 30 },
  );
});
