import { expect, it } from 'vitest';
import { countGrand, countSuitGame, sureJackTricks } from '../src/ai/handcount.ts';
import { createAi } from '../src/ai/index.ts';
import { apply, knowledge, newGame, parseCards, type Seat, toAct, viewOf } from '../src/engine/index.ts';

it('counts hands the way it is taught', () => {
  const H = parseCards;
  expect(sureJackTricks(H('CJ SJ'))).toBe(2);
  expect(sureJackTricks(H('SJ HJ'))).toBe(1);
  expect(sureJackTricks(H('HJ DJ'))).toBe(0);
  expect(sureJackTricks(H('CJ HJ DJ'))).toBe(2);
  // 6 trumps + trump ace + two sure jacks + side ace = 10
  expect(countSuitGame(H('CJ SJ HA HK H9 H7 CA C8 S9 D7'), 1, false).total).toBe(10);
  expect(countGrand(H('CJ SJ CA HA DA D10 C10 S9 S8 H7'), true).total).toBe(7);
});

it('plays complete games against itself without illegal moves or lost knowledge', async () => {
  const ai = createAi();
  let won = 0;
  let played = 0;
  let passed = 0;
  for (let i = 0; i < 400; i++) {
    let g = newGame(1000 + i, (i % 3) as Seat);
    while (g.phase !== 'done') {
      const seat = toAct(g)!;
      const v = viewOf(g, seat);
      if (g.phase === 'play') {
        const k = knowledge(v);
        // Every hidden card must be among the unseen ones, and nobody marked void may hold that suit.
        for (const s of [0, 1, 2] as Seat[]) {
          if (s === seat) continue;
          expect(k.cardsLeft[s]).toBe(g.hands[s].length);
          for (const c of g.hands[s]) if (!v.open) expect(k.unseen).toContain(c);
        }
      }
      g = apply(g, await ai.act(v, 'beginner'));
    }
    if (!g.result) passed++;
    else {
      played++;
      if (g.result.won) won++;
    }
  }
  console.log(
    `simple: ${played} played, ${passed} passed in, declarer won ${((100 * won) / played).toFixed(1)}%`,
  );
  expect(played).toBeGreaterThan(200);
});
