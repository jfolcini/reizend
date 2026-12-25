/** Wording helpers. All texts use the tiny markup of ui/rich.tsx. */
import {
  type Card,
  cardText,
  GAME_NAME,
  type Game,
  GRAND,
  type Lead,
  NULL,
  R7,
  R8,
  R9,
  R10,
  RA,
  RJ,
  RK,
  RQ,
  rankOf,
  type Seat,
  SUIT_NAME,
  type Suit,
  TRUMP,
} from '../engine/index.ts';
import { following, type Pos } from './read.ts';
import type { Names } from './types.ts';

export const t = (c: Card): string => cardText(c);
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

const WORDS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
];
/** Small numbers as words, larger ones as figures. */
export const num = (n: number): string => WORDS[n] ?? String(n);
export const count = (n: number, one: string, many = `${one}s`): string =>
  `${num(n)} ${n === 1 ? one : many}`;

/** Card points are always figures: "10 points", "1 point", "no points". */
export const pts = (n: number): string => (n === 0 ? 'no points' : `${n} ${n === 1 ? 'point' : 'points'}`);

export function list(items: readonly string[], and = 'and'): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`;
}
export const cards = (cs: readonly Card[], and = 'and'): string => list(cs.map(t), and);

export const suitName = (s: Suit): string => SUIT_NAME[s]!;
/** "hearts", "trumps" */
export const leadName = (l: Lead): string => (l === TRUMP ? 'trumps' : SUIT_NAME[l]!);
/** "heart", "trump" */
export const leadOne = (l: Lead): string => (l === TRUMP ? 'trump' : SUIT_NAME[l]!.slice(0, -1));
export const suitOne = (s: Suit): string => SUIT_NAME[s]!.slice(0, -1);
/** "an ace", "a ten" … */
export const rankWord = (c: Card): string =>
  ({
    [R7]: 'seven',
    [R8]: 'eight',
    [R9]: 'nine',
    [RQ]: 'queen',
    [RK]: 'king',
    [R10]: 'ten',
    [RA]: 'ace',
    [RJ]: 'jack',
  })[rankOf(c)]!;

export const gameName = (g: Game): string => (g === GRAND ? 'Grand' : g === NULL ? 'Null' : GAME_NAME[g]!);

/** The name of a player, or null if nobody told us. The names are given from the learner's chair: "you" is no name. */
export const nameOf = (names: Names | null | undefined, seat: Seat): string | null => {
  const name = names?.[seat]?.trim();
  return name && name.toLowerCase() !== 'you' ? name : null;
};
/** An opponent of the declarer: by name, or by where they sit. */
export const seated = (names: Names | null | undefined, me: Seat, seat: Seat, whose = 'your'): string =>
  nameOf(names, seat) ?? `the player on ${whose} ${following(me) === seat ? 'left' : 'right'}`;

/**
 * How the player thinks of the others. For a defender it is the role that counts, "your partner" and "the declarer";
 * the declarer has two opponents and needs a name or a side for each.
 */
export function who(p: Pos, seat: Seat): string {
  if (seat === p.me) return 'you';
  if (seat === p.partner) return 'your partner';
  if (seat === p.decl) return 'the declarer';
  return seated(p.names, p.me, seat);
}
/** The same for a list of facts, where a name helps to find the player at the table: "Renate (your partner)". */
export function whoAt(p: Pos, seat: Seat): string {
  const name = nameOf(p.names, seat);
  return name && !p.solo && seat !== p.me ? `${name} (${who(p, seat)})` : who(p, seat);
}
/** The same in the first person, for the thoughts. */
export function whoI(p: Pos, seat: Seat): string {
  if (seat === p.me) return 'I';
  if (seat === p.partner) return 'my partner';
  if (seat === p.decl) return 'the declarer';
  return seated(p.names, p.me, seat, 'my');
}

/** Picks one of several wordings. The same position always gets the same one. */
export function vary<T>(p: { salt: number }, key: string, options: readonly T[]): T {
  let h = p.salt >>> 0;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0;
  h ^= h >>> 15;
  return options[(h >>> 0) % options.length]!;
}

/** "about one time in four": honest about how rough it is. */
export function odds(x: number): string {
  if (x <= 0.02) return 'hardly ever';
  if (x < 0.075) return 'about one time in twenty';
  if (x < 0.13) return 'about one time in ten';
  if (x < 0.18) return 'about one time in seven';
  if (x < 0.225) return 'about one time in five';
  if (x < 0.29) return 'about one time in four';
  if (x < 0.4) return 'about one time in three';
  if (x < 0.58) return 'about every other time';
  if (x < 0.71) return 'about two times in three';
  if (x < 0.78) return 'about three times in four';
  if (x < 0.86) return 'about four times in five';
  if (x < 0.95) return 'about nine times in ten';
  return 'nearly always';
}
/** The same with the stress on how rare it is: "only about one time in ten", but never "only hardly ever". */
export const onlyOdds = (x: number, most = 1): string =>
  x <= 0.02 || x > most ? odds(x) : `only ${odds(x)}`;
/** "beats ♠K about one time in three", but "hardly ever beats ♠K": the two extremes go before the verb. */
export const howOften = (x: number, verb: string, rest = '', often = odds(x)): string =>
  (['hardly ever', 'nearly always'].includes(often) ? [often, verb, rest] : [verb, rest, often])
    .filter(Boolean)
    .join(' ');
