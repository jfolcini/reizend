/** What the history of all deals says about the learner. */
import { renderToString } from 'preact-render-to-string';
import { afterEach, describe, expect, it } from 'vitest';
import { BalanceTable } from '../src/app/play/Balance.tsx';
import { balance } from '../src/app/play/balance.ts';
import { cleanSlate, type GameRecord, recordGame } from '../src/app/progress.ts';

let at = 1000;
const game = (over: Partial<GameRecord>): GameRecord => ({
  seed: 1,
  dealer: 0,
  at: at++,
  declarer: 0,
  won: true,
  scores: [0, 0, 0],
  ...over,
});
const wrong = (mistake: number, blunder = 0): Pick<GameRecord, 'verdicts'> => ({
  verdicts: { best: 5, good: 0, slip: 1, mistake, blunder },
});
const none = { well: 0, of: 0 };

describe('the balance of all deals', () => {
  it('counts a lost game of somebody else as won', () => {
    const b = balance([
      game({ won: true }),
      game({ won: false }),
      game({ declarer: 1, won: true }),
      game({ declarer: 2, won: false }),
      game({ declarer: 1, won: false }),
    ]);
    expect(b).toEqual({
      alone: { well: 1, of: 2 },
      defending: { well: 2, of: 3 },
      ramsch: none,
      mistakes: null,
    });
  });

  it('counts a Ramsch for whoever does not pay, and a deal that was thrown in for nobody', () => {
    const b = balance([
      game({ declarer: null, won: false, pub: [0, -70, 0] }),
      game({ declarer: null, won: false, pub: [-61, 0, 0] }),
      game({ declarer: null, won: false, pub: [120, 0, 0] }),
      game({ declarer: null, won: false }),
    ]);
    expect(b.ramsch).toEqual({ well: 2, of: 3 });
    expect([b.alone, b.defending]).toEqual([none, none]);
  });

  it('compares the last ten deals with those before, as soon as there is something to compare', () => {
    const early = Array.from({ length: 5 }, () => game(wrong(3, 1)));
    const late = Array.from({ length: 10 }, (_, i) => game(wrong(i % 2)));
    expect(balance(early.slice(1)).mistakes).toBeNull();
    expect(balance(early).mistakes).toEqual({ lately: 4, before: null });
    expect(balance([...early.slice(1), ...late]).mistakes).toEqual({ lately: 0.5, before: null });
    expect(balance([...early, ...late]).mistakes).toEqual({ lately: 0.5, before: 4 });
  });
});

describe('the table under the score sheet', () => {
  afterEach(() => cleanSlate());
  const text = (): string =>
    renderToString(<BalanceTable />)
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');

  it('is not there before the first deal, and shows only what there has been', () => {
    expect(text()).toBe('');
    recordGame(game({ declarer: 2, won: false }));
    expect(text()).toMatch(/All your deals alle deine Spiele Defending im Gegenspiel won 1 of 1/);
    expect(text()).not.toMatch(/Alone|Ramsch|Mistakes/);
    recordGame(game({ declarer: null, won: false, pub: [-61, 0, 0] }));
    expect(text()).toMatch(/Ramsch got away 0 of 1/);
  });
});
