/**
 * The hand count club players teach (Thomas Kinback's 8½-point rule) and the Grand rule of five.
 * They are deliberately simple enough to do in your head; the lab measures how well they hold up.
 */
import { type Card, isJack, R9, R10, RA, RJ, RK, RQ, rankOf, suitOf } from '../engine/cards.ts';
import { type Game, isTrump } from '../engine/rules.ts';

export interface CountLine {
  label: string;
  points: number;
}
export interface HandCount {
  total: number;
  lines: CountLine[];
}

/**
 * Jack tricks nobody can take away from you. Going down from the jack of clubs, every jack the
 * others hold costs you one of yours to force it out.
 */
export function sureJackTricks(hand: readonly Card[]): number {
  let debt = 0;
  let tricks = 0;
  for (let s = 3; s >= 0; s--) {
    if (!hand.includes(s * 8 + RJ)) debt++;
    else if (debt > 0) debt--;
    else tricks++;
  }
  return tricks;
}

function sideSuitPoints(ranks: readonly number[]): number {
  const a = ranks.includes(RA);
  const t = ranks.includes(R10);
  const k = ranks.includes(RK);
  const q = ranks.includes(RQ);
  if (a && t && k) return 2.5;
  if (a && t) return 2;
  if (a) return 1;
  if (t && k) return 1;
  if (t) return 0.5;
  if (k && q && ranks.some((r) => r <= R9)) return 0.5;
  return 0;
}

const SUIT = ['diamonds', 'hearts', 'spades', 'clubs'];

/** Suit games: aim for 8½ before you see the skat. */
export function countSuitGame(hand: readonly Card[], game: Game, isForehand: boolean): HandCount {
  const lines: CountLine[] = [];
  const add = (label: string, points: number): void => {
    if (points > 0) lines.push({ label, points });
  };
  const trumps = hand.filter((c) => isTrump(c, game));
  add(`${trumps.length} trumps`, trumps.length);
  const has = (r: number): boolean => trumps.some((c) => !isJack(c) && rankOf(c) === r);
  add('trump ace counts double', has(RA) ? 1 : 0);
  add('trump ten counts double', has(R10) ? 1 : 0);
  const sure = sureJackTricks(hand);
  add(`${sure} sure jack trick${sure === 1 ? '' : 's'}`, sure);
  for (let s = 3; s >= 0; s--) {
    if (s === game) continue;
    const ranks = hand.filter((c) => suitOf(c) === s && !isJack(c)).map(rankOf);
    add(`side strength in ${SUIT[s]}`, sideSuitPoints(ranks));
  }
  add('forehand: you lead', isForehand ? 0.5 : 0);
  return { total: lines.reduce((n, l) => n + l.points, 0), lines };
}

/** Grand: each jack, each ace and the lead count one, the jack of clubs one more. Five to consider, six or more to play. */
export function countGrand(hand: readonly Card[], isForehand: boolean): HandCount {
  const lines: CountLine[] = [];
  const jacks = hand.filter(isJack);
  const aces = hand.filter((c) => rankOf(c) === RA);
  if (jacks.length)
    lines.push({ label: `${jacks.length} jack${jacks.length === 1 ? '' : 's'}`, points: jacks.length });
  if (jacks.some((c) => suitOf(c) === 3)) lines.push({ label: 'jack of clubs counts double', points: 1 });
  if (aces.length)
    lines.push({ label: `${aces.length} ace${aces.length === 1 ? '' : 's'}`, points: aces.length });
  if (isForehand) lines.push({ label: 'forehand: you lead', points: 1 });
  return { total: lines.reduce((n, l) => n + l.points, 0), lines };
}
