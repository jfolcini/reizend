/** "It all depends on ♥A": near the end the coach names the one card that decides. What it says has to come true in the layouts. */
import { describe, expect, it } from 'vitest';
import { SimpleAi } from '../src/ai/simple.ts';
import { load, movesReaching } from '../src/ai/solver.ts';
import { keyCard, keyText, keyThoughts } from '../src/coach/layouts.ts';
import { classMask, type Pos, read, type World, worlds } from '../src/coach/read.ts';
import { odds } from '../src/coach/words.ts';
import {
  apply,
  type Card,
  type GameState,
  NULL,
  newGame,
  popcount,
  type Seat,
  sumPoints,
  toAct,
  viewOf,
} from '../src/engine/index.ts';
import { untidy } from './helpers/coach.ts';

/** Does my side still win this layout if I play this card and everybody plays on with open cards? */
function wins(p: Pos, w: World, c: Card): boolean {
  const cardsOf = (mask: number): Card[] => p.k.unseen.filter((x) => (mask >>> x) & 1);
  const hidden = ([0, 1, 2] as Seat[]).filter((s) => s !== p.me).flatMap((s) => cardsOf(w[s]));
  const skat = p.k.skatPoints ?? sumPoints(p.k.unseen) - sumPoints(hidden);
  load({
    game: p.game,
    declarer: p.decl,
    hands: w,
    leader: p.v.leader,
    trick: p.v.trick,
    points: p.k.declarerPoints + skat,
  });
  // The solver says after which cards the declarer reaches the points, and in a Null after which the declarer has to take a trick.
  const reached = ((movesReaching(p.solo ? p.target : p.theirTarget) >>> c) & 1) === 1;
  const declarerWins = p.game === NULL ? !reached : reached;
  return declarerWins === p.solo;
}

async function* endings(deals: number): AsyncGenerator<Pos> {
  const ai = new SimpleAi();
  for (let seed = 0; seed < deals; seed++) {
    let g: GameState = newGame(seed, (seed % 3) as Seat);
    while (g.phase !== 'done') {
      const v = viewOf(g, toAct(g)!);
      if (g.phase === 'play' && v.hand.length <= 5 && v.hand.length > 1) yield read(v);
      g = apply(g, await ai.act(v));
    }
  }
}

describe('the card that decides', () => {
  it('is named only where the layouts bear it out, and with the right words for how often', async () => {
    let firm = 0;
    let loose = 0;
    for await (const p of endings(40)) {
      if (p.v.open) continue;
      for (const best of p.legal)
        for (const other of p.legal) {
          const k = best === other ? null : keyCard(p, best, other);
          if (!k) continue;
          const fits = worlds(p)
            .slice(0, 90)
            .filter((w) =>
              k.card === undefined
                ? popcount(w[k.seat] & classMask(p, k.void!)) === 0
                : ((w[k.seat] >>> k.card) & 1) === 1,
            );
          const share = (c: Card): number => fits.filter((w) => wins(p, w, c)).length / fits.length;
          expect(k.wins.best).toBeCloseTo(share(best), 6);
          expect(k.wins.other).toBeCloseTo(share(other), 6);
          expect(k.wins.best).toBeGreaterThan(k.wins.other);
          for (const x of keyThoughts(p, k, best)) expect(untidy(x)).toBeNull();
          const text = keyText(p, k, best, other);
          if (k.firm) {
            firm++;
            expect(share(best) - share(other)).toBeGreaterThan(0.7);
            expect(text).toMatch(/^It all depends on /);
          } else if (text === null) expect(odds(share(best))).toBe(odds(share(other)));
          else {
            loose++;
            expect(text).toMatch(/^Much depends on /);
            expect(text).toContain(odds(share(best)));
            expect(text).toContain(odds(share(other)));
          }
          if (text) expect(untidy(text)).toBeNull();
        }
    }
    expect(firm).toBeGreaterThan(20);
    expect(loose).toBeGreaterThan(5);
  });
});
