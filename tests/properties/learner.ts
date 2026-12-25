/** The learner at the table: what they may do, what they do, and what has to be true each time. */
import { expect } from 'vitest';
import { positionBefore, skipping } from '../../src/app/play/state.ts';
import type { Table } from '../../src/app/play/table.ts';
import { type Action, type GameState, type HouseRules, type Seat, toAct } from '../../src/engine/index.ts';
import { decide } from './arbitraries.ts';
import { may } from './rulebook.ts';

export const pick = <T>(all: readonly T[], n: number): T => all[n % all.length]!;
export const manner = { auction: 'any', games: [0, 1, 2, 3, 4, 5], jumps: false, sense: true } as const;

/** Every combination of house rules, the official rules first. */
export const HOUSES: readonly HouseRules[] = (['off', 'bidders', 'anyone'] as const).flatMap((kontra) =>
  (['off', 'plain', 'push'] as const).map((ramsch) => ({ kontra, ramsch })),
);

/** Who does this: the player to act, except for the words that may be said out of turn. */
export function actor(g: GameState, a: Action): Seat | null {
  if (a.type === 'kontra') return a.seat;
  return a.type === 're' || a.type === 'concede' ? g.declarer : toAct(g);
}

/** What the learner does at this point. 0 stands for the plainest thing, and nobody speaks for somebody else. */
export function choice(g: GameState, n: number): Action {
  const a = decide(g, n, manner);
  return actor(g, a) === 0 ? a : decide(g, 0, manner);
}

/** Does what the learner could do now, or something that is not possible, and checks what the table says to it. */
export function act(table: Table, a: Action): void {
  const { deal, game: g, quiz, done, prefs } = table.state;
  const before = table.state;
  const mine = g !== null && actor(g, a) === 0;
  const now =
    g !== null &&
    !quiz &&
    !skipping(table.state) &&
    (table.myTurn || a.type === 'kontra' || a.type === 're' || a.type === 'concede');
  const why = table.act(a);
  if (!(mine && now && may(g, a))) {
    expect(why, `${JSON.stringify(a)} should have been refused`).not.toBeNull();
    expect(table.state, 'what is refused changes nothing').toBe(before);
    return;
  }
  expect(why, JSON.stringify(a)).toBeNull();
  const { log, moves } = table.state.deal!;
  // A question about the last trick comes first. The card stays in the hand then.
  if (done && prefs.test && log.length === deal!.log.length) return;
  expect(log).toHaveLength(deal!.log.length + 1);
  expect(moves.at(-1)?.action).toEqual(a);
}

/** Everything is as it was before the last decision. Returns what has been taken back. */
export function takeBack(table: Table): Action | null {
  const { deal } = table.state;
  const move = deal?.moves.at(-1);
  if (!deal || !move) return null;
  const was = positionBefore(deal, move);
  table.takeBack();
  expect(table.state.game).toEqual(was);
  return move.action;
}
