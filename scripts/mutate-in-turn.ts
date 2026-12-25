/**
 * Which files Stryker changes this week. All of them in one go take hours, so the weekly job takes one group after the other
 * and has been through everything after five weeks.
 *
 *   npm run test:mutation -- --mutate "$(node scripts/mutate-in-turn.ts)"
 *   node scripts/mutate-in-turn.ts 3      the group of another week
 */
import process from 'node:process';
import { isMain } from './is-main.ts';

/** Groups of about the same size. */
export const TURNS: readonly (readonly string[])[] = [
  ['src/engine/value.ts', 'src/engine/house.ts', 'src/engine/text.ts'],
  ['src/engine/bidding.ts', 'src/engine/rules.ts'],
  ['src/app/play/state.ts'],
  ['src/engine/game.ts'],
  ['src/engine/knowledge.ts', 'src/engine/cards.ts'],
];

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** Weeks since the first Monday of 1970, so that the turn goes on over the end of a year. */
export const weekOf = (time: number): number => Math.floor((time - 4 * (WEEK / 7)) / WEEK);
export const turnOf = (week: number): string => TURNS[week % TURNS.length]!.join(',');

if (isMain(import.meta.url)) console.log(turnOf(Number(process.argv[2] ?? weekOf(Date.now()))));
