/**
 * The end of a deal with every card known: plain minimax, small enough for three or four cards each. Independent
 * of the big solver in src/ai, which checks it in the tests.
 */
import {
  type Card,
  type Game,
  legalCards,
  pointsOf,
  type Seat,
  strength,
  trickPoints,
  winningIndex,
} from '../../../engine/index.ts';

export interface Ending {
  game: Game;
  declarer: Seat;
  hands: readonly [readonly Card[], readonly Card[], readonly Card[]];
  leader: Seat;
  /** Cards on the table in playing order. */
  trick: readonly Card[];
}

export interface Line {
  /** Card points the declarer takes from here on. */
  points: number;
  /** The cards that lead there, in playing order. */
  cards: Card[];
}

export const toPlay = (e: Ending): Seat => ((e.leader + e.trick.length) % 3) as Seat;

export function after(e: Ending, c: Card): { next: Ending; won: number } {
  const seat = toPlay(e);
  const hands = e.hands.map((h, s) =>
    s === seat ? h.filter((x) => x !== c) : h,
  ) as unknown as Ending['hands'];
  const trick = [...e.trick, c];
  if (trick.length < 3) return { next: { ...e, hands, trick }, won: 0 };
  const winner = ((e.leader + winningIndex(trick, e.game)) % 3) as Seat;
  return {
    next: { ...e, hands, trick: [], leader: winner },
    won: winner === e.declarer ? trickPoints(trick) : 0,
  };
}

/** Among equally good cards people play the cheap one, so the lines shown should do that too. */
export const modest =
  (game: Game) =>
  (a: Card, b: Card): number =>
    pointsOf(a) - pointsOf(b) || strength(a, game) - strength(b, game);

/** What happens if everybody sees everything and nobody errs. */
export function best(e: Ending): Line {
  const seat = toPlay(e);
  const hand = e.hands[seat];
  if (hand.length === 0) return { points: 0, cards: [] };
  const wants = seat === e.declarer ? 1 : -1;
  let found: Line | null = null;
  for (const c of [...legalCards(hand, e.trick, e.game)].sort(modest(e.game))) {
    const { next, won } = after(e, c);
    const line = best(next);
    const points = line.points + won;
    if (!found || (points - found.points) * wants > 0) found = { points, cards: [c, ...line.cards] };
  }
  return found!;
}

/** The best line after each legal card of the player to move. */
export function linesOf(e: Ending): Map<Card, Line> {
  const out = new Map<Card, Line>();
  for (const c of legalCards(e.hands[toPlay(e)], e.trick, e.game)) {
    const { next, won } = after(e, c);
    const line = best(next);
    out.set(c, { points: line.points + won, cards: [c, ...line.cards] });
  }
  return out;
}

export interface PlayedTrick {
  leader: Seat;
  cards: Card[];
  winner: Seat;
  points: number;
}

/** Cuts a line of cards into tricks. */
export function tricksOf(e: Ending, line: readonly Card[]): PlayedTrick[] {
  const out: PlayedTrick[] = [];
  let leader = e.leader;
  let trick = [...e.trick];
  for (const c of line) {
    trick.push(c);
    if (trick.length < 3) continue;
    const winner = ((leader + winningIndex(trick, e.game)) % 3) as Seat;
    out.push({ leader, cards: trick, winner, points: trickPoints(trick) });
    leader = winner;
    trick = [];
  }
  return out;
}
