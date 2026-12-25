/** Cards that fit what the learner wants to practice. */
import { describe, expect, it } from 'vitest';
import { kontraQuestion } from '../src/app/play/dealing.ts';
import type { Wish } from '../src/app/play/state.ts';
import { hashOf, parseRoute } from '../src/app/shell-route.ts';
import { GRAND, NULL, PUB_RULES, RAMSCH, refusedAtOnce, viewOf, whyNotKontra } from '../src/engine/index.ts';
import { rig, until } from './helpers/table-rig.ts';

/** Deals with a skipped auction until the cards are on the table, and says what is played by whom. */
async function dealt(seed: number, wish: Wish, set: Parameters<typeof rig>[3] = {}) {
  const { table } = rig(seed, {}, null, { auction: 'skip', ...set });
  table.setPrefs({ wish });
  void table.next();
  await until(() => table.state.game?.phase === 'play');
  const g = table.state.game!;
  table.leave();
  return { game: g.contract?.game, declarer: g.declarer, seed: g.seed, g };
}
const SEEDS = [1, 2, 3, 4, 5, 6];

describe('whoever wishes for certain cards', () => {
  it('plays alone, or does not', async () => {
    for (const seed of SEEDS) expect((await dealt(seed, 'alone')).declarer).toBe(0);
    for (const seed of SEEDS) expect((await dealt(seed, 'defend')).declarer).not.toBe(0);
  });

  it('plays a Grand, a Null or a Ramsch himself', async () => {
    for (const seed of SEEDS) {
      expect(await dealt(seed, 'grand')).toMatchObject({ game: GRAND, declarer: 0 });
      expect(await dealt(seed, 'null')).toMatchObject({ game: NULL, declarer: 0 });
      expect(await dealt(seed, 'ramsch', { pub: PUB_RULES })).toMatchObject({ game: RAMSCH, declarer: null });
    }
  });

  it('may always say Kontra after wishing for it, with a hand that is worth one or looks like it', async () => {
    const answers = new Set<string | null>();
    for (const seed of [...SEEDS, 7, 8, 9, 10]) {
      const { g } = await dealt(seed, 'kontra');
      expect(g.declarer).not.toBe(0);
      expect(whyNotKontra(viewOf(g, 0))).toBeNull();
      const spoke = refusedAtOnce(g.bidding, 0, g.dealer) !== 18;
      answers.add(kontraQuestion(g.hands[0], g.contract!.game, spoke));
    }
    // Both kinds turn up, and never a hand without a question.
    expect(answers).toEqual(new Set(['yes', 'tempting']));
  });

  it('defends against suit games only, as long as Grand and Null have not come up in the lessons', async () => {
    for (const seed of SEEDS) {
      const { game, declarer } = await dealt(seed, 'defend', { suitsOnly: true });
      expect(declarer).not.toBe(0);
      expect(game).toBeLessThan(GRAND);
    }
  });
});

it('has an address for every kind of cards, and none of them is taken for a puzzle', () => {
  for (const wish of ['alone', 'defend', 'grand', 'null', 'kontra', 'ramsch'] as const) {
    expect(parseRoute(`#play-${wish}`)).toEqual({ at: 'play', wish });
    expect(hashOf({ at: 'play', wish })).toBe(`#play-${wish}`);
  }
  expect(parseRoute('#play-loose-ends')).toEqual({ at: 'play', from: 'loose-ends' });
});
