/** A property is only as good as the deals it is tried on. Do they contain everything the rules talk about? */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { GAME_NAME, type Game, type GameState } from '../../src/engine/index.ts';
import { DECLARED, played } from './arbitraries.ts';

const ends = (won: boolean, game: Game) => (g: GameState) =>
  g.contract?.game === game && g.result?.won === won;

const HAPPENS: Readonly<Record<string, (g: GameState) => boolean | undefined>> = {
  ...Object.fromEntries(
    DECLARED.flatMap((game) => [
      [`${GAME_NAME[game]} is won`, ends(true, game)],
      [`${GAME_NAME[game]} is lost`, ends(false, game)],
    ]),
  ),
  'a hand game': (g) => g.contract?.hand,
  'open cards': (g) => g.contract?.ouvert,
  'a promise is kept': (g) => g.contract?.schneiderAnnounced && g.result?.won,
  'a promise is broken': (g) =>
    g.contract?.schneiderAnnounced && !g.result?.won && (g.result?.declarerPoints ?? 0) > 60,
  'Schneider for the defenders': (g) => g.result?.schneider && g.result.won,
  'Schneider for the declarer': (g) => g.result?.schneider && !g.result.won,
  'Schwarz for the defenders': (g) => g.result?.schwarz && g.result.won,
  'Schwarz for the declarer': (g) => g.result?.schwarz && !g.result.won,
  'sixty each': (g) => g.result?.declarerPoints === 60 && g.tricks.length === 10,
  'overbid with enough points': (g) => g.result?.overbid && g.result.declarerPoints > 60,
  'somebody gives up': (g) => g.result?.reason.includes('gave up'),
  Kontra: (g) => g.kontra?.re === false,
  Re: (g) => g.kontra?.re,
  'nobody plays': (g) => !g.result && !g.ramsch,
  'a Ramsch': (g) => g.ramsch !== null,
  'a Ramsch with a maiden': (g) => g.ramsch?.result?.virgins.length === 1,
  'the skat is handed on unseen': (g) => (g.ramsch?.shoved.length ?? 0) > 0,
  'two cards are handed on': (g) => g.ramsch?.passed.some((p) => p !== null),
};

describe('the random deals', () => {
  it('contain whatever can happen at a table', async () => {
    const stories = fc.boolean().chain((sense) => played({ stop: 'end', sense, jumps: !sense }));
    const deals = (await fc.sample(stories, { numRuns: 1500, seed: 32 })).map((p) => p.game);
    const never = Object.keys(HAPPENS).filter((what) => !deals.some((g) => HAPPENS[what]!(g)));
    expect(never).toEqual([]);
  });
});
