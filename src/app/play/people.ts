/** The two regulars. Renate bids what is in the hand, Jupp bids what might be in the skat. */
import type { BidAdvice } from '../../ai/types.ts';
import {
  type BidAction,
  type BidState,
  floorBid,
  list,
  minimumCall,
  nextBid,
  type Seat,
} from '../../engine/index.ts';

export type Regular = 1 | 2;

export interface Person {
  seat: Regular;
  name: string;
  /** One line for the screen before the deal. */
  about: string;
  /** "stop her", "stop him" */
  object: 'her' | 'him';
  /** How this player passes. */
  pass: string;
  /** Uses the coarse sayings. */
  coarse: boolean;
  /** Talks this much more or less than average. */
  talk: number;
}

export const PEOPLE: Record<Regular, Person> = {
  1: {
    seat: 1,
    name: 'Renate',
    about: 'Bids only what is there.',
    object: 'her',
    pass: 'Passe',
    coarse: false,
    talk: 0.7,
  },
  2: {
    seat: 2,
    name: 'Jupp',
    about: 'Bids what might still come.',
    object: 'him',
    pass: 'Weg',
    coarse: true,
    talk: 1.3,
  },
};

export const NAMES: readonly [string, string, string] = ['You', PEOPLE[1].name, PEOPLE[2].name];
export const nameOf = (s: Seat): string => NAMES[s];
/** The regular who defends together with the learner. */
export const partnerAgainst = (declarer: Seat): Regular => (declarer === 1 ? 2 : 1);
/** "Jupp and you": the learner comes last, and small, unless he stands alone. */
export const namesOf = (seats: readonly Seat[]): string => {
  const others = seats.filter((s) => s !== 0).map(nameOf);
  if (!seats.includes(0)) return list(others);
  return others.length ? list([...others, 'you']) : 'You';
};
/** "You pass", "Renate passes" */
export const verb = (s: Seat, you: string, they: string): string => `${nameOf(s)} ${s === 0 ? you : they}`;

/**
 * How high this player goes. Both start from the same estimate, which already allows for choosing the game after
 * seeing the skat. Renate passes when no single game looks better than three out of five. Jupp goes up to two
 * numbers higher as long as some game would cover it and is at least a coin toss, and opens on such a hand too.
 */
export function limitFor(seat: Regular, advice: BidAdvice): number {
  const { limit } = advice;
  const games = advice.games.filter((g) => g.value >= 18);
  if (seat === 1) return games.some((g) => g.win >= 0.6) ? limit : 0;
  const cover = games.reduce((m, g) => (g.win >= 0.5 ? Math.max(m, floorBid(g.value)) : m), 0);
  const reach = limit ? (nextBid(nextBid(limit) ?? limit) ?? limit) : 20;
  return Math.max(limit, Math.min(cover, reach));
}

/** The next word in the auction for a player who goes up to `limit`. */
export function nextWord(b: BidState, limit: number): BidAction {
  if (b.stage === 'fore-alone') return limit >= 18 ? { type: 'bid', value: 18 } : { type: 'pass' };
  if (b.turn === b.listener) return limit >= b.value ? { type: 'hold' } : { type: 'pass' };
  const min = minimumCall(b);
  return min !== null && min <= limit ? { type: 'bid', value: min } : { type: 'pass' };
}
