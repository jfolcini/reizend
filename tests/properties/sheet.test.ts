/** The score sheet: does it say what somebody with a pencil would have written? */
import * as fc from 'fast-check';
import { describe, expect } from 'vitest';
import { goalOf, hasPubScores, rowScores, sheetRow, totals } from '../../src/app/play/state.ts';
import { type GameState, matadors, NULL, tournamentScores } from '../../src/engine/index.ts';
import { played, SEATS } from './arbitraries.ts';
import { forAll } from './property.ts';

const evening = fc.array(
  fc
    .boolean()
    .chain((sense) => played({ stop: 'end', sense, jumps: !sense }))
    .map((p) => p.game),
  { maxLength: 8 },
);
/** What this deal brings each of the three in a pub. */
const inThePub = (g: GameState): number[] =>
  SEATS.map((s) => g.ramsch?.result?.scores[s] ?? (g.result && g.declarer === s ? g.result.score : 0));

describe('the score sheet', () => {
  forAll('adds up to what every single deal brought, in the pub and in a tournament', [evening], (deals) => {
    const sums = totals(deals.map((g) => sheetRow(g, 0)));
    for (const s of SEATS) {
      expect(sums[s].plain).toBe(deals.reduce((n, g) => n + inThePub(g)[s]!, 0));
      expect(sums[s].tournament).toBe(
        deals.reduce((n, g) => n + (g.result ? tournamentScores(g.declarer!, 3, g.result)[s]! : 0), 0),
      );
      const own = deals.filter((g) => g.declarer === s);
      expect(sums[s].won).toBe(own.filter((g) => g.result!.won).length);
      expect(sums[s].won + sums[s].lost).toBe(own.length);
    }
  });

  forAll('has the same columns in every row, whatever was played', [evening], (deals) => {
    for (const g of deals) {
      const row = sheetRow(g, 3);
      expect(rowScores(row)).toEqual(inThePub(g));
      expect([row.seed, row.dealer, row.takenBack]).toEqual([g.seed, g.dealer, 3]);
      expect(row.declarer).toBe(g.declarer);
      const c = g.contract;
      if (g.result && c && c.game !== NULL) {
        const m = matadors([...g.dealt.hands[g.declarer!], ...g.dealt.skat], c.game);
        expect(row.tops).toBe(`${m.with ? 'with' : 'without'} ${m.count}`);
      } else expect(row.tops).toBe('');
    }
  });

  forAll('says so if a rule of the pub has decided anything on it', [evening], (deals) => {
    const pub = deals.some((g) => g.kontra !== null || g.ramsch !== null);
    expect(hasPubScores(deals.map((g) => sheetRow(g, 0)))).toBe(pub);
  });
});

describe('the goal that is shown during the play', () => {
  forAll(
    'was reached if and only if you have won, as long as it was a matter of points',
    [played({ auction: 'alone', stop: 'end' })],
    ({ states, game, log }) => {
      fc.pre(log.at(-1)!.type !== 'concede' && game.declarer !== null);
      // In a hand game the skat may still change what the bid needs, so ask when it is over.
      const goal = goalOf(states.at(-1)!);
      if (goal === null || game.result!.overbid) return;
      const mine = game.declarer === 0 ? game.result!.declarerPoints : game.result!.defenderPoints;
      if (game.declarer === 0) expect(mine >= goal).toBe(game.result!.won);
      else expect(mine >= goal).toBe(!game.result!.won);
    },
    { runs: 200 },
  );
});
