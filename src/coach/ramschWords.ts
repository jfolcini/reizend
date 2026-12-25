/** Words for a Ramsch, where jacks are the only trumps and nobody has a partner. */
import { type Card, type Lead, leadOf, RAMSCH, type Suit, TRUMP } from '../engine/index.ts';
import type { RamschPos } from './ramschRead.ts';
import { count, num, seated, suitName, suitOne } from './words.ts';

export const kindOf = (c: Card): Lead => leadOf(c, RAMSCH);
/** "heart", "jack" */
export const one = (l: Lead): string => (l === TRUMP ? 'jack' : suitOne(l as Suit));
/** "hearts", "jacks" */
export const many = (l: Lead): string => (l === TRUMP ? 'jacks' : suitName(l as Suit));
/** "one heart is", "three hearts are" */
export const someAre = (n: number, l: Lead): string =>
  `${count(n, one(l), many(l))} ${n === 1 ? 'is' : 'are'}`;
/** "the one heart that is out is", "both hearts that are out are", "all five hearts that are out are" */
export const allAre = (n: number, l: Lead): string =>
  n === 1
    ? `the one ${one(l)} that is out is`
    : `${n === 2 ? 'both' : `all ${num(n)}`} ${many(l)} that are out are`;
/** Who gets a trick that I stay out of. With a player still to come nobody knows. */
export const taker = (p: RamschPos): string =>
  p.topSeat === null || p.after.length ? 'one of the others' : seated(p.names, p.me, p.topSeat);
