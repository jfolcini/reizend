/** What the history of all deals says about the learner: how often it went well, and whether the mistakes get fewer. */
import type { GameRecord } from '../progress.ts';

/** Times it went well, out of how many. */
export interface Share {
  well: number;
  of: number;
}
export interface Balance {
  alone: Share;
  defending: Share;
  ramsch: Share;
  /** Cards per deal that the coach called a mistake: in the last deals, and before them. Null until there is enough to say. */
  mistakes: { lately: number; before: number | null } | null;
}

/** So many deals say something about how somebody plays at the moment. */
export const LATELY = 10;
const ENOUGH = 5;

const share = (games: readonly GameRecord[], well: (g: GameRecord) => boolean): Share => ({
  well: games.filter(well).length,
  of: games.length,
});
const average = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0) / all.length;

export function balance(games: readonly GameRecord[]): Balance {
  const wrong = games.flatMap(({ verdicts: v }) => (v ? [v.mistake + v.blunder] : []));
  const before = wrong.slice(0, -LATELY);
  return {
    alone: share(
      games.filter((g) => g.declarer === 0),
      (g) => g.won,
    ),
    defending: share(
      games.filter((g) => g.declarer === 1 || g.declarer === 2),
      (g) => !g.won,
    ),
    // Nobody played alone, and yet something was written down.
    ramsch: share(
      games.filter((g) => g.declarer === null && g.pub),
      (g) => g.pub![0] >= 0,
    ),
    mistakes:
      wrong.length >= ENOUGH
        ? {
            lately: average(wrong.slice(-LATELY)),
            before: before.length >= ENOUGH ? average(before) : null,
          }
        : null,
  };
}
