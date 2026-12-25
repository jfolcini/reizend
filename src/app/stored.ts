/**
 * For whatever comes back from a store: written by this version, by an older one, by another device, or damaged. Nothing in it
 * is taken on trust. These are the questions that all readers ask.
 */
import { type Card, type Game, type Pair, RAMSCH } from '../engine/index.ts';

/** Something that should be a T: each of its keys may be there, with anything at all behind it. */
export type Stored<T> = { readonly [K in keyof T]?: unknown };

export const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
export const isText = (x: unknown): x is string => typeof x === 'string';
/** How many, or the how-manieth: a whole number from 0 on. */
export const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && Number(x) >= 0;
export const isCard = (x: unknown): x is Card => isCount(x) && x < 32;
export const isPair = (x: unknown): x is Pair => Array.isArray(x) && x.length === 2 && x.every(isCard);
export const isGame = (x: unknown): x is Game => isCount(x) && x <= RAMSCH;
/** Only what fits. */
export const list = <T>(x: unknown, is: (y: unknown) => y is T): T[] =>
  Array.isArray(x) ? x.filter(is) : [];
