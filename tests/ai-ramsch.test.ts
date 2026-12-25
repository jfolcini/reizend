/** The computer players in a Ramsch. The bare table they think on is tested in ai-ramsch-table.test.ts, the push in ai-ramsch-push.test.ts. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DirectAi, LEVELS } from '../src/ai/direct.ts';
import { dealLayouts } from '../src/ai/layouts.ts';
import { finish } from '../src/ai/play.ts';
import { adviseRamsch, RAMSCH_CLUB, RAMSCH_MASTER, ramschSlip, ramschSteps } from '../src/ai/ramschPlay.ts';
import * as T from '../src/ai/ramschTable.ts';
import {
  type Action,
  apply,
  type Card,
  cardText,
  fromMask,
  type GameState,
  isJack,
  knowledge,
  legalActions,
  legalCards,
  parseCards,
  pointsOf,
  RAMSCH,
  rng,
  suitOf,
  toAct,
  type View,
  viewOf,
} from '../src/engine/index.ts';
import { layOut, playCard, playedDown, ramschDeal, ramschWith, SEATS } from './helpers/ramsch.ts';

/** The master with all the time in the world, so that a busy machine changes nothing. */
const PATIENT = { layouts: 300, budget: Number.POSITIVE_INFINITY, atLeast: 300 };
const play = (g: GameState, cards: string): GameState => parseCards(cards).reduce(playCard, g);
const best = (g: GameState): Card => adviseRamsch(viewOf(g, toAct(g)!), PATIENT).options[0]!.card;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('advice for a card', () => {
  it('names every legal card once, best first, with sensible numbers', () => {
    const random = rng(8);
    for (let seed = 0; seed < 60; seed++) {
      const g = playedDown(ramschDeal(seed), 1 + (seed % 10), random);
      const v = viewOf(g, toAct(g)!);
      const { options, samples } = adviseRamsch(v, { ...PATIENT, layouts: 20 });
      expect(options.map((o) => o.card).sort((a, b) => a - b)).toEqual(
        [...legalCards(v.hand, v.trick, RAMSCH)].sort((a, b) => a - b),
      );
      expect(samples).toBeGreaterThan(0);
      options.forEach((o, i) => {
        const what = `deal ${seed}, ${cardText(o.card)}`;
        if (i > 0) expect(o.score, what).toBeLessThanOrEqual(options[i - 1]!.score);
        expect(o.win, what).toBeGreaterThanOrEqual(0);
        expect(o.win, what).toBeLessThanOrEqual(1);
        expect(o.points, what).toBeGreaterThanOrEqual(0);
        expect(o.points, what).toBeLessThanOrEqual(120);
        expect(Math.abs(o.expected ?? Number.NaN), what).toBeLessThanOrEqual(240);
      });
    }
  });

  it('gives equal cards the same numbers: neighbors in one hand that are worth the same, jacks above all', () => {
    const random = rng(19);
    let jacks = 0;
    for (let seed = 0; seed < 120; seed++) {
      const g = playedDown(ramschDeal(200 + seed), 3 + (seed % 8), random);
      const v = viewOf(g, toAct(g)!);
      const { options } = adviseRamsch(v, { ...PATIENT, layouts: 12 });
      const alive = [...v.hand, ...v.trick, ...knowledge(v).unseen].sort((a, b) => a - b);
      const lane = (c: Card): number => (isJack(c) ? 4 : suitOf(c));
      for (const o of options) {
        const lower = alive.filter((c) => lane(c) === lane(o.card) && c < o.card).at(-1);
        const twin = options.find((x) => x.card === lower);
        if (!twin || pointsOf(twin.card) !== pointsOf(o.card)) continue;
        expect(
          { ...o, card: 0 },
          `deal ${200 + seed}: ${cardText(o.card)} and ${cardText(twin.card)}`,
        ).toEqual({
          ...twin,
          card: 0,
        });
        if (isJack(o.card)) jacks++;
      }
    }
    expect(jacks).toBeGreaterThan(10);
  });

  it('is the same every time it is asked', () => {
    const v = viewOf(playedDown(ramschDeal(4), 7, rng(4)), 1);
    expect(adviseRamsch(v, PATIENT)).toEqual(adviseRamsch(v, PATIENT));
  });

  it('counts every shove double on the sheet, and nothing else changes', () => {
    const g = playedDown(ramschDeal(12, 'plain'), 6, rng(12));
    const v = viewOf(g, toAct(g)!);
    const once = adviseRamsch(v, PATIENT).options;
    for (const [shoved, factor] of [
      [[0], 2],
      [[0, 1], 4],
      [[0, 1, 2], 8],
    ] as const) {
      const more = adviseRamsch({ ...v, shoved: [...shoved] }, PATIENT).options;
      once.forEach((o, i) => {
        expect(more[i]).toEqual({ ...o, expected: more[i]!.expected });
        expect(more[i]!.expected).toBeCloseTo(factor * o.expected!, 9);
      });
    }
  });
});

describe('the last three cards', () => {
  /** For each card: safe whatever the others do, lost whatever they do, or neither, in all ways to deal the hidden cards. */
  function certainty(v: View, g: GameState): Map<Card, 'safe' | 'lost' | 'open'> {
    const l = dealLayouts(v, knowledge(v), 700, rng(1));
    expect(l.complete).toBe(true);
    const cards = legalCards(v.hand, v.trick, RAMSCH);
    const safe = new Set(cards);
    const lost = new Set(cards);
    for (let i = 0; i < l.count; i++) {
      const hands = SEATS.map((s) => fromMask(l.hands[s][i]!)) as unknown as GameState['hands'];
      layOut(g, hands, fromMask(l.skat[i]!));
      for (const c of cards) {
        T.save();
        T.put(c);
        if (!T.getsAway(v.seat, false)) safe.delete(c);
        if (T.getsAway(v.seat, true)) lost.delete(c);
        T.restore();
      }
    }
    return new Map(cards.map((c) => [c, safe.has(c) ? 'safe' : lost.has(c) ? 'lost' : 'open']));
  }

  it('knows what is certain, says 100 % and 0 % only then, and takes a certain card unless another promises clearly more', () => {
    const random = rng(6);
    const seen = { safe: 0, lost: 0, open: 0 };
    let taken = 0;
    let left = 0;
    for (let seed = 0; seed < 120; seed++) {
      const g = playedDown(ramschDeal(3000 + seed), 2 + (seed % 2), random);
      const v = viewOf(g, toAct(g)!);
      const truth = certainty(v, g);
      const { options } = adviseRamsch(v, { ...PATIENT, layouts: 1500 });
      for (const o of options) {
        const what = `deal ${3000 + seed}, ${cardText(o.card)}: ${truth.get(o.card)}`;
        const is = truth.get(o.card)!;
        seen[is]++;
        if (is === 'open') {
          expect(o.win, what).toBeGreaterThan(0);
          expect(o.win, what).toBeLessThan(1);
        } else expect(o.win, what).toBeCloseTo(is === 'safe' ? 1 : 0, 9);
      }
      const kinds = new Set(truth.values());
      if (!kinds.has('safe') || kinds.size === 1) continue;
      if (truth.get(options[0]!.card) === 'safe') taken++;
      else left++;
    }
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(20);
    expect(taken).toBeGreaterThan(5);
    expect(left).toBeLessThan(taken / 3);
  });

  it('lets the club player and a hurried master guess without claiming anything for certain', () => {
    const g = playedDown(ramschDeal(3001), 3, rng(1));
    const v = viewOf(g, toAct(g)!);
    const inHurry = finish(ramschSteps(v, RAMSCH_MASTER, rng(1), { hurry: true }));
    for (const { options } of [adviseRamsch(v, { ...RAMSCH_CLUB, budget: PATIENT.budget }), inHurry])
      for (const o of options) {
        expect(o.win).toBeGreaterThan(0);
        expect(o.win).toBeLessThan(1);
      }
  });
});

describe('a march', () => {
  it('is taken if it is certain: the jacks first, then the clubs', () => {
    // Only the jack of diamonds can stop it, and only if a club is led too early.
    for (let seed = 1; seed <= 5; seed++) {
      let g = ramschWith({ mine: 'CJ SJ HJ CA C10 CK CQ C9 C8 C7', left: 'DJ', seed });
      expect(isJack(best(g)), `deal ${seed}`).toBe(true);
      const random = rng(seed);
      while (g.phase === 'play') {
        const seat = toAct(g)!;
        const cards = legalCards(g.hands[seat], g.trick, RAMSCH);
        g = playCard(g, seat === 0 ? best(g) : cards[Math.floor(random() * cards.length)]!);
      }
      expect(g.ramsch!.result!.march, `deal ${seed}`).toBe(0);
    }
  });

  it('brings 120 points and not one more, although the forecast leaves room for a mistake', () => {
    const g = ramschWith({ mine: 'CJ SJ HJ DJ CA C10 CK CQ C9 C8' });
    for (const o of adviseRamsch(viewOf(g, 0), PATIENT).options) expect(o.points).toBe(120);
  });

  it('is stopped by whoever still can, even if the trick is expensive', () => {
    // The left neighbor leads and has taken everything so far. The own ace of hearts can take a trick now, or be thrown away later.
    const start = ramschWith({
      mine: 'HA H7 D7 D8 D9 S7 S8 S9 C7 C8',
      left: 'CJ SJ HJ DJ CA C10 CK SA HK H10',
      right: 'H9 H8 HQ DA D10 DK DQ SQ CQ C9',
      skat: 'S10 SK',
    });
    let g = play(start, 'C7 CA C9'); // left takes the first trick with the ace
    g = play(g, 'CJ CQ C8');
    // Not a club in sight any more: small cards go on the jacks.
    g = play(g, 'SJ SQ S9 HJ DQ S8 DJ DK S7 C10 HQ D9 CK D10 D8');
    expect(g.tricks.every((t) => t.winner === 1)).toBe(true);
    expect(g.tricks).toHaveLength(7);
    g = play(g, 'HK H8');
    expect(toAct(g)).toBe(0);
    // Ducking with the seven hands the lead back: spade ace and ten of hearts would complete the march unless the ace of hearts comes then.
    const { options } = adviseRamsch(viewOf(g, 0), PATIENT);
    expect(cardText(options[0]!.card)).toBe(cardText(parseCards('HA')[0]!));
    expect(options[0]!.score).toBeGreaterThan(20);
  });
});

describe('habits', () => {
  it('gets rid of the ten under an ace, though a seven would stay under it too', () => {
    const start = ramschWith({
      mine: 'D7 D9 D10 S7 S8 H7 H8 C7 C8 C9',
      left: 'DA DQ SA SK HA HK HQ CA CK CQ',
      right: 'D8 DK S9 SQ H9 H10 C10 CJ SJ HJ',
    });
    const g = play(start, 'S7 SA S9 DA D8');
    expect(toAct(g)).toBe(0);
    expect(cardText(best(g))).toBe(cardText(parseCards('D10')[0]!));
  });

  it('never slips into a card that everybody would laugh at', () => {
    const random = rng(15);
    let slips = 0;
    for (let seed = 0; seed < 80; seed++) {
      const g = playedDown(ramschDeal(5000 + seed), 3 + (seed % 7), random);
      const v = viewOf(g, toAct(g)!);
      const advice = adviseRamsch(v, { ...RAMSCH_CLUB, budget: PATIENT.budget });
      const card = ramschSlip(v, advice);
      const [first] = advice.options;
      const chosen = advice.options.find((o) => o.card === card);
      expect(chosen, `deal ${5000 + seed}`).toBeDefined();
      expect(first!.score - chosen!.score, `deal ${5000 + seed}`).toBeLessThanOrEqual(5);
      if (card !== first!.card) slips++;
    }
    expect(slips).toBeGreaterThan(20);
  });
});

describe('time', () => {
  it('stops at the budget, whatever a layout costs', () => {
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => {
      now += 7;
      return now;
    });
    const v = viewOf(ramschDeal(3), toAct(ramschDeal(3))!);
    const steps = ramschSteps(v, { layouts: 1500, budget: 350, atLeast: 6 });
    let n = 0;
    while (!steps.next().done) n++;
    // The first layouts are free. After that one look at the clock per layout, seven milliseconds each.
    expect(n).toBeGreaterThanOrEqual(350 / 7);
    expect(n).toBeLessThanOrEqual(350 / 7 + 6);
  });

  it('comes to an end after a few layouts when somebody is in a hurry, or when there is no time at all', () => {
    const v = viewOf(ramschDeal(3), toAct(ramschDeal(3))!);
    const { atLeast } = RAMSCH_MASTER;
    expect(
      finish(ramschSteps(v, { ...RAMSCH_MASTER, budget: PATIENT.budget }, rng(1), { hurry: true })).samples,
    ).toBe(atLeast);
    expect(adviseRamsch(v, { ...RAMSCH_MASTER, budget: 0 }).samples).toBe(atLeast);
  });

  it('works in small steps: a hurried answer needs no more than one block of layouts', async () => {
    const ai = new DirectAi(() => new Promise((done) => setTimeout(done, 0)));
    const v = viewOf(ramschDeal(3), toAct(ramschDeal(3))!);
    const full = LEVELS.master.ramsch;
    LEVELS.master.ramsch = { ...full, layouts: 1_000_000, budget: PATIENT.budget };
    try {
      const answer = ai.play(v, 'master');
      setTimeout(() => ai.hurry(), 30);
      const { samples } = await answer;
      expect(samples).toBeGreaterThanOrEqual(full.atLeast);
      expect(samples).toBeLessThan(1_000_000);
    } finally {
      LEVELS.master.ramsch = full;
    }
  });
});

describe('whole Ramsch deals', () => {
  it('are played legally at every strength, with and without the push', async () => {
    // The same thoughts as in the app, only fewer of them.
    const full = LEVELS.master.ramsch;
    LEVELS.master.ramsch = { ...full, layouts: 40 };
    const ai = new DirectAi();
    for (const kind of ['plain', 'push'] as const)
      for (const [strength, deals] of [
        ['beginner', 20],
        ['club', 8],
        ['master', 2],
      ] as const)
        for (let seed = 0; seed < deals; seed++) {
          let g = ramschDeal(seed, kind);
          while (g.phase !== 'done') {
            const a: Action = await ai.act(viewOf(g, toAct(g)!), strength);
            // Applying it would throw as well; this says which action it was.
            if (a.type !== 'push') expect(legalActions(g)).toContainEqual(a);
            g = apply(g, a);
          }
          expect(g.ramsch!.result).not.toBeNull();
        }
    LEVELS.master.ramsch = full;
  });
});
