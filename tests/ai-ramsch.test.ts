import { describe, expect, it } from 'vitest';
import { DirectAi, LEVELS } from '../src/ai/direct.ts';
import * as T from '../src/ai/ramschTable.ts';
import {
  type Action,
  apply,
  deal,
  fromMask,
  type GameState,
  type HouseRules,
  legalActions,
  legalCards,
  newGame,
  RAMSCH,
  rng,
  type Seat,
  seatTally,
  sumPoints,
  toAct,
  toMask,
  viewOf,
} from '../src/engine/index.ts';

const SEATS = [0, 1, 2] as const;

/** A deal in which everybody has passed. */
function ramsch(seed: number, kind: 'plain' | 'push' = 'plain'): GameState {
  const rules: HouseRules = { kontra: 'off', ramsch: kind };
  let g = newGame(seed, (seed % 3) as Seat, deal(seed, (seed % 3) as Seat), rules);
  while (g.phase === 'bidding') g = apply(g, { type: 'pass' });
  return g;
}

/** Puts a game on the bare table of the simulation. */
function lay(g: GameState): void {
  const tally = seatTally(g.tricks);
  for (const s of SEATS) {
    T.hands[s] = toMask(g.hands[s]);
    T.points[s] = tally.points[s];
    T.tricks[s] = tally.tricks[s];
  }
  T.at[T.LEADER] = g.leader;
  T.at[T.PLACE] = g.trick.length;
  T.at[T.FIRST] = g.trick[0] ?? 0;
  T.at[T.SECOND] = g.trick[1] ?? 0;
  T.at[T.LEFT] = toMask([...g.hands.flat(), ...g.skat]);
  T.at[T.SKAT] = sumPoints(g.skat);
}

describe('the bare table', () => {
  it('knows the same legal cards, winners, points and scores as the engine', () => {
    const random = rng(41);
    for (let seed = 0; seed < 250; seed++) {
      let g = ramsch(seed);
      lay(g);
      while (g.phase === 'play') {
        const seat = toAct(g)!;
        const cards = legalCards(g.hands[seat], g.trick, RAMSCH);
        expect(T.toMove()).toBe(seat);
        expect(fromMask(T.legal())).toEqual([...cards].sort((a, b) => a - b));
        const card = cards[Math.floor(random() * cards.length)]!;
        T.put(card);
        g = apply(g, { type: 'play', card });
      }
      const result = g.ramsch!.result!;
      expect([...T.points], `deal ${seed}`).toEqual(result.points);
      expect(
        SEATS.map((s) => T.scoreOf(T.sheet(), s)),
        `deal ${seed}`,
      ).toEqual(result.scores);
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
        ['beginner', 25],
        ['club', 12],
        ['master', 2],
      ] as const)
        for (let seed = 0; seed < deals; seed++) {
          let g = ramsch(seed, kind);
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
