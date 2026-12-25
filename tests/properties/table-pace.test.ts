/**
 * Whoever plays at the table has as much time as they like. The scheduler of fast-check decides whose thoughts are finished
 * next, the coach's or those of one of the regulars, and nobody at the table may notice.
 */
import * as fc from 'fast-check';
import { describe, expect, vi } from 'vitest';
import type { Ai } from '../../src/ai/types.ts';
import { actionCode, owesAnswer } from '../../src/app/play/state.ts';
import type { View } from '../../src/engine/index.ts';
import { fakeAi, rig, simple, tick } from '../helpers/table-rig.ts';
import { act, choice, HOUSES, takeBack } from './learner.ts';
import { forAll } from './property.ts';

/** One deal of a learner who has made up their mind: what they do is up to the position, not to the clock. */
const plans = fc.record(
  {
    seed: fc.nat({ max: 99_999 }),
    house: fc.constantFrom(...HOUSES),
    auction: fc.constantFrom('bid', 'skip'),
    story: fc.array(fc.nat({ max: 999 }), { minLength: 1, maxLength: 20 }),
    /** Where they take back what they have done, and do it once more. */
    wavers: fc.uniqueArray(fc.nat({ max: 35 }), { maxLength: 4 }),
  },
  { noNullPrototype: true },
);
type Plan = typeof plans extends fc.Arbitrary<infer P> ? P : never;

/** Plays the deal. `others` lets somebody else go on, and says whether there may be more to come. */
async function playDeal(p: Plan, ai: Ai, others: () => Promise<boolean>) {
  const { table, games } = rig(p.seed, { ai }, null, { house: p.house, auction: p.auction });
  const wavers = new Set(p.wavers);
  void table.next({ seed: p.seed });
  for (let idle = 0; !table.over && idle < 3; ) {
    const { deal, game } = table.state;
    const at = deal!.log.length;
    const n = p.story[at % p.story.length]!;
    if (owesAnswer(table.state) && n % 2 === 0) table.playOn();
    else if (owesAnswer(table.state)) act(table, { type: 're' });
    else if (table.myTurn) act(table, choice(game!, n));
    else {
      idle = (await others()) || table.state.game !== game ? 0 : idle + 1;
      continue;
    }
    if (wavers.delete(at)) takeBack(table);
  }
  expect(table.over, 'somebody is waiting for somebody else').toBe(true);
  while (await others());
  const { deal, sheet } = table.state;
  return { log: deal!.log.map(actionCode).join(' '), sheet, history: games.map(({ at: _, ...g }) => g) };
}

/** The rule-of-thumb players again, but the scheduler decides who has finished thinking next. */
function slowly(s: fc.Scheduler): Ai {
  const later =
    <A>(about: string, think: (v: View) => Promise<A>) =>
    async (v: View): Promise<A> => {
      await s.schedule(Promise.resolve(), `seat ${v.seat} thinks about: ${about}`);
      return think(v);
    };
  return fakeAi({
    bid: later('bid', (v) => simple.bid(v)),
    skat: later('skat', (v) => simple.skat(v)),
    declare: later('declare', (v) => simple.declare(v)),
    push: later('push', (v) => simple.push(v)),
    kontra: later('kontra', (v) => simple.kontra(v)),
    play: later('play', (v) => simple.play(v)),
    act: later('act', (v) => simple.act(v)),
  });
}

describe('the pace of the table', () => {
  forAll(
    'ends every deal the same way, with the same verdicts, however slowly anybody thinks',
    [plans, fc.scheduler()],
    async (plan, s) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        const quick = await playDeal(plan, fakeAi({}), async () => {
          await tick();
          return false;
        });
        // Now and then somebody runs out of patience, and the rule of thumb steps in.
        s.scheduleSequence(
          Array.from({ length: 4 }, () => ({
            builder: async () => void vi.advanceTimersByTime(1000),
            label: 'a second passes',
          })),
        );
        const slow = await playDeal(plan, slowly(s), async () => {
          await tick();
          if (s.count() === 0) return false;
          await s.waitNext(1);
          return true;
        });
        expect(slow).toEqual(quick);
      } finally {
        vi.useRealTimers();
      }
    },
    { runs: 40 },
  );
});
